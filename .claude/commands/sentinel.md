# /sentinel

Multi-site portfolio health surface. Routes to Sentinel — the standing AI agency
at `C:\Users\frank\sentinel\`.

## Usage

```
/sentinel                          → status overview
/sentinel status                   → portfolio status (latest snapshots)
/sentinel brief                    → today's daily brief (Markdown)
/sentinel brief 2026-05-06         → specific date's brief
/sentinel scan <site>              → fresh scan one site
/sentinel scan --all               → fresh scan every site
/sentinel audit <site> [judge]     → run judges against snapshot
/sentinel sites                    → list configured sites
/sentinel doctor                   → capability check
```

## What this command does

Invokes the `sentinel` skill (above) and dispatches to the CLI for actual data.

For status/brief queries, reads the latest snapshot/brief files directly without re-scanning
(snapshots are time-series JSON, briefs are Markdown — both human-readable).

For scan requests, shells out to:
```bash
node C:/Users/frank/sentinel/packages/cli/bin/sentinel.mjs <subcommand> [args]
```

For audit requests, the skill loads the judge prompt + relevant snapshots and
emits a verdict per the judge's output schema. The current Claude session IS the judge.

## When to use

- Morning: "what shipped, what's red, what to fix today"
- After a deploy: "did anything regress on <site>"
- Before a content launch: "audit <site> for SEO + schema + freshness"
- Weekly: "generate the weekly retro" (when synthesizer is built)

## When NOT to use

- For one-time questions about a single page — use the relevant FrankX skill directly
- For deploy execution — Sentinel reads, doesn't push (use `/v` or `/frankx-ai-deploy`)
- For content authoring — Sentinel audits, doesn't write (use `/factory` or `/polish-content`)

## Related

- `/v` — Vercel/Next.js excellence swarm (deploy + fix)
- `/design-gods` — design audit dispatch
- `/research` — daily research operations
- `/seo-check` — focused SEO audit on FrankX (Sentinel is broader)
