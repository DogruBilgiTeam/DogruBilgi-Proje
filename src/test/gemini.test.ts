import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiEvents, splitGeminiFrames } from "@/lib/gemini";
import { researchStream } from "@/lib/research.server";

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
  it("does not call any provider when the owner's key is missing", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const output = await new Response(researchStream("Gökyüzü neden mavi?")).text();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(output).type).toBe("error");
  });
  it("streams grounded Gemini answers to the existing website", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-credential");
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
  });
});
