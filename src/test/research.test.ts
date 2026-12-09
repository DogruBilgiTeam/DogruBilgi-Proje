import { describe, expect, it } from "vitest";
import { questionSchema, sourceSchema, readableAnswer } from "@/lib/research";

describe("research safeguards", () => {
  it("rejects empty questions", () =>
    expect(questionSchema.safeParse({ question: "   " }).success).toBe(false));
  it("preserves a general-topic Turkish question", () =>
    expect(questionSchema.parse({ question: "  Gökyüzü neden mavi?  " }).question).toBe(
      "Gökyüzü neden mavi?",
    ));
  it("does not allow unsafe source links", () =>
    expect(sourceSchema.safeParse({ title: "Source", url: "javascript:alert(1)" }).success).toBe(
      false,
    ));
  it("keeps real HTTPS sources", () =>
    expect(sourceSchema.parse({ title: "NASA", url: "https://science.nasa.gov/" }).url).toBe(
      "https://science.nasa.gov/",
    ));
  it("removes provider citation markup without removing answer text", () =>
    expect(readableAnswer("Yanıt.citeturn0search0")).toBe("Yanıt."));
});
