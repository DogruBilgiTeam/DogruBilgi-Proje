import { z } from "zod";
import { sourceSchema } from "./research";

export const geminiChunkSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .optional(),
        finishReason: z.string().optional(),
        groundingMetadata: z
          .object({
            groundingChunks: z
              .array(
                z.object({
                  web: z.object({ uri: z.string(), title: z.string().optional() }).optional(),
                }),
              )
              .optional(),
            searchEntryPoint: z.object({ renderedContent: z.string().optional() }).optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  error: z.object({ code: z.number().optional() }).optional(),
});

export function geminiEvents(input: unknown) {
  const chunk = geminiChunkSchema.parse(input);
  if (chunk.error || chunk.promptFeedback?.blockReason)
    throw new Error("Gemini rejected the request");
  const candidate = chunk.candidates?.[0];
  const text =
    candidate?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("") ?? "";
  const sources = (candidate?.groundingMetadata?.groundingChunks ?? []).flatMap((item) => {
    if (!item.web) return [];
    const parsed = sourceSchema.safeParse({ title: item.web.title ?? "Kaynak", url: item.web.uri });
    return parsed.success ? [parsed.data] : [];
  });
  return {
    text,
    sources,
    html: candidate?.groundingMetadata?.searchEntryPoint?.renderedContent,
    finishReason: candidate?.finishReason,
  };
}

// Keep incomplete SSE frames between network reads, including split CRLF delimiters.
export function splitGeminiFrames(buffer: string) {
  const frames = buffer.split(/\r?\n\r?\n/);
  const rest = frames.pop() ?? "";
  const data = frames
    .map((frame) =>
      frame
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n"),
    )
    .filter(Boolean);
  return { data, rest };
}
