import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { geminiEvents, splitGeminiFrames } from "@/lib/gemini";
import { researchStream } from "@/lib/research.server";
import {
  streamResponse,
  streamChatCompletion,
  OperationFailedError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
  NetworkError,
} from "@lovable.dev/ai-gateway";

const mocks = vi.hoisted(() => ({ astra: vi.fn(), gemini: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", async (original) => ({
  ...(await original<typeof import("@lovable.dev/ai-gateway")>()),
  streamResponse: mocks.astra,
  streamChatCompletion: mocks.gemini,
}));
const outage = () =>
  new OperationFailedError("unavailable", {
    outcome: "not_started",
    httpStatus: 503,
    remote: { code: "provider_unavailable" },
  });
function gatewayStream<T>(items: T[]) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const item of items) yield item;
    },
    toResponse() {
      return new Response();
    },
  };
}
const astraAnswer = [
  { type: "response.output_text.delta", delta: "Astra yanıtı." },
  {
    type: "response.output_text.annotation.added",
    annotation: { type: "url_citation", title: "NASA", url: "https://science.nasa.gov/" },
  },
  { type: "response.completed" },
];
const geminiAnswer = [
  { choices: [{ delta: { content: "Gemini yanıtı." }, finish_reason: "stop" }] },
];
const read = async () =>
  (await new Response(researchStream("Gökyüzü neden mavi?")).text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));

beforeEach(() => {
  mocks.astra.mockReset();
  mocks.gemini.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("owner Gemini integration", () => {
  it("keeps incomplete frames for the next network read", () => {
    expect(splitGeminiFrames('data: {"a":1}\r\n\r\ndata: {"b":')).toEqual({
      data: ['{"a":1}'],
      rest: 'data: {"b":',
    });
  });
  it("uses only safe provider grounding links and hides thinking", () => {
    const result = geminiEvents({
      candidates: [
        {
          content: { parts: [{ text: "hidden", thought: true }, { text: "Yanıt" }] },
          groundingMetadata: {
            groundingChunks: [
              { web: { title: "NASA", uri: "https://science.nasa.gov/" } },
              { web: { title: "unsafe", uri: "javascript:alert(1)" } },
            ],
          },
        },
      ],
    });
    expect(result.text).toBe("Yanıt");
    expect(result.sources).toEqual([{ title: "NASA", url: "https://science.nasa.gov/" }]);
  });
  it("skips the missing owner key and uses Lovable Gemini after a safe Astra outage", async () => {
    mocks.astra.mockRejectedValue(outage());
    mocks.gemini.mockImplementation(async () => gatewayStream(geminiAnswer));
    vi.stubEnv("GOOGLE_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const output = await new Response(researchStream("Gökyüzü neden mavi?")).text();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(output).toContain("Gemini yanıtı.");
    expect(streamChatCompletion).toHaveBeenCalledWith(
      expect.objectContaining({ model: "google/gemini-3.8-flash" }),
      expect.anything(),
    );
  });
  it("streams grounded Gemini answers to the existing website", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-credential");
    mocks.astra.mockRejectedValue(outage());
    const payload = {
      candidates: [
        {
          content: { parts: [{ text: "Türkçe yanıt." }] },
          finishReason: "STOP",
          groundingMetadata: {
            groundingChunks: [{ web: { title: "NASA", uri: "https://science.nasa.gov/" } }],
          },
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(`data: ${JSON.stringify(payload)}\n\n`)),
    );
    const output = await new Response(researchStream("Gökyüzü neden mavi?")).text();
    const events = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(events.map((event) => event.type)).toEqual(["delta", "source", "done"]);
    expect(events[0].text).toBe("Türkçe yanıt.");
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
});

describe("research fallback rules", () => {
  it("always starts with GPT-6 Astra and does not call Gemini after success", async () => {
    mocks.astra.mockResolvedValue(gatewayStream(astraAnswer));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const output = await read();
    expect(streamResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-6-astra",
        tools: [{ type: "web_search" }],
        tool_choice: "required",
      }),
      expect.anything(),
    );
    expect(output.map((e) => e.type)).toEqual(["delta", "source", "done"]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
  it("tries the owner key before Lovable Gemini on a definitive outage", async () => {
    const order: string[] = [];
    mocks.astra.mockImplementation(async () => {
      order.push("astra");
      throw outage();
    });
    vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-credential");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        order.push("owner");
        return new Response(null, { status: 503 });
      }),
    );
    mocks.gemini.mockImplementation(async () => {
      order.push("lovable");
      return gatewayStream(geminiAnswer);
    });
    expect((await read()).map((e) => e.type)).toEqual(["delta", "done"]);
    expect(order).toEqual(["astra", "owner", "lovable"]);
  });
  it.each([
    new PaymentRequiredError("credits"),
    new PermissionDeniedError("policy"),
    new RateLimitError("limit"),
    new NetworkError("unknown", { outcome: "unknown" }),
    new OperationFailedError("ambiguous", { outcome: "unknown", httpStatus: 503 }),
  ])("stops instead of switching for terminal or uncertain errors: %s", async (error) => {
    mocks.astra.mockRejectedValue(error);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await read()).map((e) => e.type)).toEqual(["error"]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
  it("never switches after a delivered stream fails", async () => {
    mocks.astra.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        yield astraAnswer[0];
        throw outage();
      },
    });
    expect((await read()).map((e) => e.type)).toEqual(["delta", "error"]);
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
  it("does not switch after a safety refusal", async () => {
    mocks.astra.mockResolvedValue(
      gatewayStream([{ type: "response.refusal.delta", delta: "refused" }]),
    );
    expect((await read()).map((e) => e.type)).toEqual(["error"]);
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
  it("does not replace a denied owner-key request with Lovable billing", async () => {
    mocks.astra.mockRejectedValue(outage());
    vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-credential");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 429 })));
    expect((await read()).map((e) => e.type)).toEqual(["error"]);
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
  it("stops on explicit cancellation without starting another provider", async () => {
    const abort = new AbortController();
    abort.abort();
    expect(await new Response(researchStream("Test question", abort.signal)).text()).toBe("");
    expect(streamResponse).not.toHaveBeenCalled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
});
