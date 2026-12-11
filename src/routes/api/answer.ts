import { createFileRoute } from "@tanstack/react-router";
import { questionSchema } from "@/lib/research";

export const Route = createFileRoute("/api/answer")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let input: unknown;
        try {
          input = await request.json();
        } catch {
          return Response.json({ error: "Geçerli bir soru gönderin." }, { status: 400 });
        }
        const parsed = questionSchema.safeParse(input);
        if (!parsed.success)
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? "Geçersiz soru." },
            { status: 400 },
          );
        const { researchStream } = await import("@/lib/research.server");
        return new Response(researchStream(parsed.data.question, request.signal), {
          headers: {
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
