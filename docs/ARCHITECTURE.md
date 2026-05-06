# Sentinel — Architecture

> Five layers, one substrate, many surfaces.

Sentinel is not a dashboard. It is a **standing AI agency** that watches every property
in your portfolio and judges them against the standards you wrote down.

## The five-layer model

```
┌────────────────────────────────────────────────────────────┐
│  5. SURFACES        — CLI · MCP · Web · Tauri · Email      │
├────────────────────────────────────────────────────────────┤
│  4. SYNTHESIZERS    — daily-brief · weekly-retro · alerts  │
├────────────────────────────────────────────────────────────┤
│  3. JUDGES          — perf · seo · copy · design · a11y …  │
├────────────────────────────────────────────────────────────┤
│  2. SENSORS         — PSI · Vercel · GH · Crawler · Schema │
├────────────────────────────────────────────────────────────┤
│  1. SUBSTRATE       — Sites config + JSON snapshots + SIS  │
└────────────────────────────────────────────────────────────┘
```

### Layer 1 — Substrate

The source of truth.

- **`sites/sites.config.ts`** — every property, its SLO budgets, freshness rules, target queries, brand-standard pointers.
- **`data/snapshots/<date>/<site>/<dimension>.json`** — raw sensor output. Time-series. Git-tracked.
- **`data/findings/<site>.jsonl`** — durable judge verdicts. Append-only.
- **`data/baselines/<site>.json`** — per-site CWV baselines for regression diff.
- **SIS** (optional) — when configured, findings stream to the Memory Palace via MCP.

**Why git-tracked JSON?** Diffable in PRs. Works offline. Free hosting. Agents can grep them.
No schema migrations. Fits sovereign-data philosophy. When size hurts, promote to Parquet on R2.

### Layer 2 — Sensors

Pull data. One file per source. Each sensor returns `{skipped, reason}` when it can't run — never throws.

| Sensor | Source | Auth needed |
|---|---|---|
| `psi` | PageSpeed Insights API | none (free 25k/day) |
| `vercel` | Vercel REST API | `VERCEL_TOKEN` |
| `github` | GitHub REST API | `GITHUB_TOKEN` (or none for public) |
| `crawler` | Direct fetch + head parse | none |
| `schema` | Direct fetch + JSON-LD validate | none |
| `freshness` | git log on local clone | local clone present |

Sensor contract: every sensor takes a typed input, returns a JSON-serializable object,
and writes nothing directly to disk (the CLI does the writing).

### Layer 3 — Judges

Evaluate. Each judge is a Markdown prompt + an input schema + an output schema.

Judges are dispatched in three modes:

1. **From inside Claude Code** — `/sentinel audit <site> <judge>` loads the prompt + snapshots into the current Claude context. This is the primary mode.
2. **Standalone via Anthropic API** — set `ANTHROPIC_API_KEY`, judges run autonomously and write verdicts to `data/findings/`.
3. **Background via Vercel Agent / GitHub Action** — same as #2 but scheduled.

For v0.1, mode #1 is wired. Modes #2 and #3 are roadmap (one file each).

| Judge | Reads | Standard |
|---|---|---|
| `perf` | cwv + deploys | per-site SLO budget |
| `seo` | crawl + schema | AEO checklist |
| `copy` | crawl | brand voice + AI-slop list |
| `design` | crawl + screenshots | design.md + taste.md |
| `a11y` | cwv (axe) | WCAG 2.2 AA |
| `schema` | schema | Schema.org + Google Rich Results |
| `ai-citation` | citation-probe | target query bank |
| `freshness` | freshness | per-site stale rules |

### Layer 4 — Synthesizers

Roll judgments into briefs.

- **`daily-brief.mjs`** — every site × every dimension, severity-sorted, top-actions surfaced
- **`weekly-retro.mjs`** *(roadmap)* — 7-day rollup, regressions, wins
- **`regression-report.mjs`** *(roadmap)* — acute alerts (INP regressed 40%, deploy failing)
- **`alert-router.mjs`** *(roadmap)* — fan-out to Slack / email / push

### Layer 5 — Surfaces

Read the substrate, render for humans.

- **CLI** (`sentinel scan|status|audit|brief`) — primary, scriptable
- **MCP server** (`@frankxai/sentinel-mcp`) — agents in any repo can query
- **Web** (`ops.frankx.ai`) — Next.js page, server-component reads JSON, no client JS
- **Tauri** *(planned)* — system-tray indicator, native notifications
- **Email/Slack/Discord** — alert routing
- **Claude chat** — invoke `/sentinel` skill in any Claude Code session

## Why a separate repo

Sentinel monitors `frankx.ai` *and* sibling sites. If it lived inside `frankx.ai`'s repo,
that repo would carry monitoring code for properties it doesn't own. Same reason SIS got
its own repo: substrate concerns are sovereign, not nested.

## Why no database

For v0.1, JSON snapshots in git solve every requirement:

- Diffable
- Time-series by directory structure
- Free hosting
- LLM-readable (every judge gets a directory glob to read)
- No connection pooling, no schema migrations, no infra to babysit

The cost is query speed at scale. With daily snapshots and ≤20 sites, this hits zero pain.
When size or query load hurts, promote `data/snapshots/` to Parquet on R2 + DuckDB; the
sensor + judge contracts don't change.

## Why MCP

Sentinel exposes itself as an MCP server so any of Frank's other agents (in FrankX,
Arcanea, GenCreator, etc.) can ask questions like:

- `sentinel.status({ site })` → current verdict
- `sentinel.findings({ site, since })` → recent judge findings
- `sentinel.brief({ date })` → today's full brief

This means Claude in any repo can ask "is /papa green right now?" without subprocess
shell invocation. It's the cross-repo glue.

## Why SIS integration

Without SIS, Sentinel is a fancy cron job. With SIS, every finding becomes long-term memory:

```
sensor → judge → finding ──┬──> data/snapshots/  (point-in-time fact)
                           └──> SIS via MCP      (durable memory + relationships)
                                  │
                                  ▼
                      ReasoningBank pattern learning
                                  │
                                  ▼
              "This INP regression on /papa pattern-matches the
               March incident on /library — the fix was image format.
               Should I open the PR?"
```

Memory-without-judgment is just logs. Judgment-without-memory is just one-shot audits.
The pairing is what creates compounding value.

## Anti-patterns

- **Don't recreate Vercel Analytics or Speed Insights.** They exist. Sentinel reads them.
- **Don't build a custom Lighthouse runner.** PageSpeed Insights API is free up to 25k/day.
- **Don't build a custom error tracker.** Sentry / Vercel Observability already do this.
- **Don't build a custom rank tracker.** Search Console for Google; manual probes for AI engines.
- **Don't add a database before you need one.** JSON in git is fine for ≤20 sites and daily cadence.
- **Don't build alerting before data flows reliably.** Get sensors writing for 14 days, then add alerts.

## Roadmap

See `docs/PLAYBOOK.md` for the build sequence and `MORNING-BRIEF.md` for what shipped overnight.
