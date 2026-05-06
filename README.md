# Sentinel

> A standing AI agency for creator portfolios.

Sentinel watches every site you ship — measuring engineering, SEO, design, copy, accessibility, performance, and AI-engine citation against the standards *you wrote down*. It's not a dashboard. It's a five-layer system: **sensors → judges → synthesizers → surfaces → memory**.

```
┌─────────────────────────────────────────────────────────┐
│ Memory Palace (SIS) — long-term findings + patterns     │
└────────────────▲────────────────────────────────────────┘
                 │ writes
   ┌─────────────┼─────────────┬──────────────┐
   │  Sensors    │  Judges     │ Synthesizers │  Surfaces
   │  (data in)  │ (verdicts)  │   (briefs)   │  (data out)
   ├─────────────┼─────────────┼──────────────┼──────────────
   │ Vercel API  │ perf-judge  │ daily-brief  │ /sentinel CLI
   │ PSI/Lighthouse│ seo-judge │ weekly-retro │ ops.frankx.ai
   │ GitHub API  │ copy-judge  │ regression-  │ Tauri tray
   │ Search Cons.│ design-judge│   report     │ Daily email
   │ Crawler     │ a11y-judge  │ alert-router │ Discord ping
   │ Schema valid│ schema-judge│              │ Claude chat
   │ Vercel BotID│ ai-citation │              │              
   │             │ freshness   │              │              
   └─────────────┴─────────────┴──────────────┴──────────────
                        │
                ┌───────▼──────────────────────────────┐
                │ data/snapshots/<date>/<site>/*.json  │
                │ Time-series, git-tracked, queryable  │
                └──────────────────────────────────────┘
```

## What it watches

Six creator properties (configurable in `sites/sites.config.ts`):

| Site | What |
|---|---|
| `frankx.ai` | Personal hub (FrankX OS, Library, Workshops, Watch, Research) |
| `arcanea.ai` | Retreat / consciousness brand |
| `gencreator.ai` | Generative creator empowerment |
| `starlight-intelligence.ai` | SIS public site |
| `vibeclubs.ai` | Music / events |
| `arcanea-ai-app` | Multi-agent infra (Vercel-deployed app) |

## What it judges

Eight dimensions, each automated as a Claude subagent reading your standards:

| Judge | Standard | Catches |
|---|---|---|
| `perf-judge` | Vercel Speed Insights + PSI baselines | INP/LCP/CLS regressions, bundle bloat |
| `seo-judge` | AEO checklist + schema rules | Missing FAQ, weak H2s, broken internal links |
| `copy-judge` | `frankx-brand` voice + AI-slop refusal list | "delve", "dive into", filler phrases |
| `design-judge` | `design.md` tokens + `taste.md` restraint | Off-brand colors, AI-slop gradients |
| `a11y-judge` | WCAG 2.2 (axe-core) | Contrast, ARIA, keyboard, alt text |
| `schema-judge` | Schema.org + Google Rich Results | Malformed JSON-LD, missing types |
| `ai-citation-judge` | Fixed query bank vs Perplexity/AIO/ChatGPT | Brand surfaced or invisible? |
| `freshness-judge` | Per-site stale rules | Content past its rule (papa=never, blog=90d) |

## Quickstart

```bash
git clone https://github.com/frankxai/sentinel.git
cd sentinel
cp .env.example .env  # fill in what you have, skip the rest
npm install
npm run scan -- --site frankx.ai     # one site
npm run scan:all                      # all configured sites
npm run brief                         # synthesize daily Markdown brief
```

First scan with no API keys still produces useful output — the free PSI API alone gives you CWV + Lighthouse for any public URL.

## Surfaces

Sentinel is intentionally surface-agnostic. The data layer is one folder of JSON; readers are thin.

- **CLI** (`sentinel scan|status|audit|brief`) — primary, scriptable
- **MCP server** (`@frankxai/sentinel-mcp`) — agents in any repo can query
- **Web** (`ops.frankx.ai` reads `data/snapshots/`) — shareable status page
- **Tauri** (planned) — system-tray indicator, native push
- **Email/Slack/Discord** — alert routing

## Repo layout

```
sentinel/
├── sites/              # Per-site configs (TypeScript, type-checked)
├── packages/
│   ├── core/           # Shared types, fs helpers, env
│   ├── sensors/        # Data collectors (one file per source)
│   ├── judges/         # Claude subagent prompts (Markdown)
│   ├── synthesizers/   # Brief generators (daily/weekly/regression)
│   ├── cli/            # Node CLI binary
│   └── mcp/            # MCP server for cross-repo queries
├── data/
│   ├── snapshots/      # Raw sensor output, time-series JSON
│   ├── findings/       # Judge verdicts, durable JSONL
│   ├── baselines/      # Per-site CWV baselines for regression diff
│   └── briefs/         # Markdown rollups
├── docs/               # Architecture, playbook, rubrics, integration
├── scripts/            # One-off utilities
└── .github/workflows/  # Daily cron
```

## Why a separate repo

Sentinel monitors `frankx.ai` *and* sibling sites. If it lived inside `frankx.ai`'s repo, that repo would carry monitoring code for properties it doesn't own. Same reason SIS got its own repo: substrate concerns are sovereign, not nested.

## Status

v0.1 — bootstrapped 2026-05-07. Build sequence in `docs/PLAYBOOK.md`. Morning brief in `MORNING-BRIEF.md`.

## License

MIT. Free to fork, extend, run on your own portfolio. If you do, I want to hear about it.
