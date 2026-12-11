<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Application rules

- Keep the single-question research interface in the home route; this is not a persistent chat product.
- Keep provider calls in `research.server.ts` and validated streamed events behind `/api/answer` so secrets stay server-only. Use the Gateway SDK for workspace models and direct Gemini only for the owner’s secret.
- Switch providers only on a definitive pre-execution availability failure; never on credit/policy limits, refusals, cancellation, or delivered/unknown streams, to avoid bypasses and duplicate billing.
- Source cards must come from provider grounding metadata with safe HTTP(S) URLs, never model-invented links.
- Define the editorial palette and reusable visual styles in `src/styles.css` with semantic tokens.
- Exclude SDK-generated model declarations from lint formatting; regenerate them with the SDK CLI rather than editing generated files.

- Validate Gemini SSE chunks in `gemini.ts` and render Google search suggestions in a sandboxed frame, so provider output cannot execute scripts in the app.
