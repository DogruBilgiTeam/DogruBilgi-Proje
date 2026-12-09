import { z } from "zod";

export const questionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Lütfen en az 3 karakterlik bir soru yazın.")
    .max(1500, "Sorunuz en fazla 1.500 karakter olabilir."),
});
export const sourceSchema = z.object({
  title: z.string(),
  url: z
    .string()
    .url()
    .refine((url) => /^https?:\/\//.test(url)),
});
export type Source = z.infer<typeof sourceSchema>;
export const researchEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("source"), source: sourceSchema }),
  z.object({ type: z.literal("searchSuggestions"), html: z.string() }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export function readableAnswer(text: string) {
  return text.replace(/cite[^]+/g, "");
}
