# Sentinel System

> A standing AI agency for creator portfolios.

**Sentinel watches every site you ship — and judges them against the standards you wrote down.** Engineering performance, SEO, copy quality, design, accessibility, structured data, AI-engine citation, content freshness. Eight dimensions. Every day. One Markdown brief.

It is **not a dashboard.** It is a five-layer system: sensors → judges → synthesizers → surfaces → memory.

```
SUBSTRATE      sites/sites.config.ts + JSON snapshots + SIS Memory Palace hooks
SENSORS        psi · vercel · github · crawler · schema · freshness ·
               sitemap · robots · tls · dns · og-quality · internal-links
JUDGES         perf · seo · copy · design · a11y · schema · ai-citation · freshness
SYNTHESIZERS   daily-brief · regression-detection · trend-builder
SURFACES       CLI · MCP server · Next.js dashboard · Claude skill · cron
```

## Why

In 2024, observability meant Lighthouse + uptime checks. In 2026, that's necessary but not sufficient. The traffic moat is **AI-engine citation** (Perplexity, ChatGPT search, Google AI Overviews, Claude). The quality moat is **compounding standards over years.**

Most creators with 3+ properties end up with three tools, four blind spots, and zero compounding learning. Sentinel is a different pattern: data sovereign in your repo, judges as Markdown prompts you can fork, and an agentic surface that lives in your editor.

Read [`docs/MANIFESTO.md`](docs/MANIFESTO.md) for the philosophy.

## Five-minute install

```bash
git clone https://github.com/frankxai/sentinel.git
cd sentinel
cp .env.example .env       # leave it blank — Sentinel runs degraded-but-useful
npm install                # adds @modelcontextprotocol/sdk and nothing else
node packages/cli/bin/sentinel.mjs doctor
```

```bash
# First scan — uses free PSI + zero-auth crawler/schema/freshness/sitemap
node packages/cli/bin/sentinel.mjs scan --site frankx-ai
node packages/cli/bin/sentinel.mjs status
node packages/cli/bin/sentinel.mjs brief
```

## What's in the box

### 12 sensors (free-tier first)

| Sensor | Source | Auth |
|---|---|---|
| `psi` | PageSpeed Insights | none (25k/day free) |
| `vercel` | Vercel REST API | `VERCEL_TOKEN` |
| `github` | GitHub REST API | optional |
| `crawler` | Direct fetch + head parser | none |
| `schema` | JSON-LD validator | none |
| `freshness` | git log on local clones | local |
| `sitemap` | sitemap.xml audit | none |
| `robots` | robots.txt + 16 AI-bot directives | none |
| `tls` | TLS handshake + cert health | none |
| `dns` | A/CNAME/MX/TXT/CAA records | none |
| `og-quality` | OG image reachability + duplicate detection | none |
| `internal-links` | Route → route graph + orphan detection | none |

### 8 judges (Markdown prompts you can read)

| Judge | Standard |
|---|---|
| `perf` | per-site SLO budgets (LCP / INP / CLS / Performance) |
| `seo` | AEO checklist + schema rules |
| `copy` | brand voice + AI-slop refusal list |
| `design` | `design.md` tokens + `taste.md` restraint |
| `a11y` | WCAG 2.2 AA |
| `schema` | Schema.org + Google Rich Results expectations |
| `ai-citation` | per-site target query bank across 4 AI engines |
| `freshness` | per-site `maxAgeDays` rules |

Each judge is a `.md` file in `packages/judges/` with input/output schemas. Run autonomously with `--autonomous` (needs `ANTHROPIC_API_KEY`) or dispatched from inside Claude Code via `/sentinel`.

### 6 surfaces

- **CLI** — `sentinel scan|status|audit|brief|sites|doctor`
- **MCP server** — `@frankxai/sentinel-mcp` exposes status / findings / brief / history / sites tools
- **Next.js dashboard** — `app/ops/sites/page.tsx`, Server Component reading JSON, no client JS
- **Claude skill** — `/sentinel` slash command in any Claude Code session
- **GitHub Actions cron** — daily scan, commit snapshots, upload brief as artifact
- **Daily brief Markdown** — `data/briefs/<date>.md`, with sparkline trends + regressions

## Cost

| Mode | Daily cost |
|---|---|
| Sensors only (no judges) | **$0** — free PSI + GitHub public + zero-auth probes |
| + Vercel deploy telemetry | $0 (Vercel API is free) |
| + Autonomous judges (Sonnet 4.6, prompt-cached) | **~$0.05/day** for 6 sites × 8 judges |
| + Autonomous judges (Opus 4.7) | ~$0.40/day |

Prompt caching cuts judge costs ~10x. Brand standards + judge prompts cache once, cost-per-call drops to cache-read tier ($0.30/M for Sonnet vs $3/M uncached).

## Surfaces matrix

|  | Best for | Setup time |
|---|---|---|
| CLI | scripting, cron, daily ritual | done |
| MCP | cross-repo glue (any Claude session can query) | 5 min |
| Web | sharing publicly, status badge | done (FrankX integration) |
| Email | morning ritual, inbox-archived | 30 min (Resend) |
| Tauri | always-running tray, native push | deferred (use CLI for 30d first) |

## Documentation

- [`docs/MANIFESTO.md`](docs/MANIFESTO.md) — what we believe
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — the 5-layer system
- [`docs/PLAYBOOK.md`](docs/PLAYBOOK.md) — SLOs, runbooks, build sequence
- [`docs/EXCELLENCE-RUBRICS.md`](docs/EXCELLENCE-RUBRICS.md) — 8 judgment dimensions in detail
- [`docs/QUICKSTART.md`](docs/QUICKSTART.md) — 5-min onboarding
- [`docs/SIS-INTEGRATION.md`](docs/SIS-INTEGRATION.md) — durable findings via Memory Palace
- [`docs/2026-BEST-PRACTICES.md`](docs/2026-BEST-PRACTICES.md) — what's baked in
- [`docs/SURFACES.md`](docs/SURFACES.md) — when to use which surface
- [`docs/VISUAL-IDENTITY.md`](docs/VISUAL-IDENTITY.md) — brand direction
- [`MORNING-BRIEF.md`](MORNING-BRIEF.md) — what shipped overnight + how to use it
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to add sensors / judges / surfaces

## Tests

```bash
npm test          # 36 tests, runs in <2s
```

Built on Node's `node:test` runner. Zero dependencies. Tests live as `*.test.mjs` next to source.

## Status

**v0.3.0** — bootstrapped 2026-05-07. 12 sensors operational. 8 judge prompts. Autonomous Claude runner with prompt caching + cost telemetry. AI citation probe (Perplexity API auto + AIO/ChatGPT/Claude manual). SIS Memory Palace write integration. Daily brief with regression detection, sparkline trends, top-actions ranking. 36 tests. First public push 2026-05-08.

Roadmap in [`docs/PLAYBOOK.md`](docs/PLAYBOOK.md). Won't ship v1.0 until 60 days running on a real portfolio.

## License

MIT. Free to fork, extend, run on your own portfolio. If you do, we want to hear about it.

— Frank Riemer · friemerx@gmail.com
