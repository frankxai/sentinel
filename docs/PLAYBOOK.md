# Sentinel — Playbook

> SLOs, error budgets, runbooks, and the build sequence.

## Service Level Objectives (SLOs)

Each site declares budgets in `sites/sites.config.ts` under `slo`. Sentinel enforces them.

### Default budget guidance (May 2026)

| Metric | Aggressive | Standard | Generous |
|---|---|---|---|
| Lighthouse Performance | 95+ | 90+ | 85+ |
| LCP (p75) | 2000ms | 2500ms | 3000ms |
| INP (p75) | 150ms | 200ms | 250ms |
| CLS (p75) | 0.05 | 0.1 | 0.1 |
| TBT (p75) | 150ms | 200ms | 300ms |

Use **Aggressive** for: critical funnels, Substrate / canon sites (must signal quality), high-intent landing pages.

Use **Standard** for: most marketing sites, brand hubs, blog/library sections.

Use **Generous** for: heavy interactive apps, internal tools, multi-agent dashboards.

### Error budgets

Each metric gets an error budget per 30 days:

```
budget_burn = (measured - threshold) × duration_violated
```

When `budget_burn > monthly_allowance`, you stop feature work and fix the regression.

For v0.1 we observe and report; auto-pause is roadmap.

## Freshness rules

Per-site rules in `freshnessRules`. Each rule is `{ pattern, maxAgeDays, reason }`.

**`maxAgeDays: null`** = never stale by design. Use for memorials, canonical specs, foundational documents.

**Default rules to consider:**
- `/research/` — 30d (research recency)
- `/blog/` — 90d (blog cadence)
- `/library/` — 180d (book content is slow)
- `/playbook` or `/guide` — 30d (tactics decay fast)
- `/events`, `/sessions` — 14d (must be current)
- catch-all `/` — 60d default

## Target query banks (AI citation)

For each site, declare 5–10 queries that represent target intent. Sentinel probes:

- **Perplexity** — citation rank in answer
- **Google AI Overviews** — appearance + brand mention
- **ChatGPT search** — citation list
- **Claude** — when search is enabled

A query "wins" when at least 2 of 4 engines cite the brand. Aggregate <50% wins → `red`.

### How to pick target queries

1. **High-intent searches** that should land on you ("AI architect frameworks", not "AI")
2. **Branded variants** ("Frank Riemer AI architect")
3. **Comparison queries** ("Vercel AI SDK vs LangGraph for creators")
4. **Solution queries** ("personal AI center of excellence")
5. **Unique-to-you concepts** ("agentic content officer", "gencreator framework")

Avoid queries you couldn't realistically rank for. The point is to detect drift, not aspire.

## Runbooks

### Runbook: deploy went red

1. Check `sentinel status` for the site
2. Look at `data/snapshots/<date>/<site>/deploys.json` for the failure
3. Check `latestProduction.url` (the failed deploy preview)
4. Open Vercel dashboard → deployments → click failed → read build logs
5. Common causes: typecheck errors, missing env vars, OOM during build, third-party API timeout
6. After fix, verify with `sentinel scan --site <id> --sensors vercel` (single-sensor scan is fast)

### Runbook: INP regression on a route

1. Identify regressing route from brief
2. Check `data/snapshots/<date>/<site>/cwv.json` for opportunities array
3. If "reduce-unused-javascript" or "minimize-main-thread-work" present, profile with Chrome DevTools Performance Insights
4. Likely culprits: large client-component bundle, expensive event handlers, third-party scripts
5. Quick fix: add `dynamic` import for heavy components, move logic to server component where possible
6. After fix, deploy and re-scan; INP regression usually visible in next scan

### Runbook: schema invalid on a route

1. Identify route from `schema-judge` output
2. Open the page in browser, view source, copy the JSON-LD block
3. Paste into [Schema Markup Validator](https://validator.schema.org/)
4. Fix in source: usually missing required field per schema.org type
5. Common: `BreadcrumbList` missing `position`, `Article` missing `datePublished`, `FAQPage.mainEntity` array malformed
6. Deploy + re-scan

### Runbook: AI citation lost on a query

1. Confirm the loss: search the query yourself in Perplexity / ChatGPT
2. Check what sources ARE cited — read top 3 to see what they have that you don't
3. Common gaps:
   - Missing FAQ schema (huge for AI Overview eligibility)
   - Title doesn't include the query phrase
   - First 100 words don't establish authority on the topic
   - Page lacks H2-as-questions structure
4. Don't write a NEW page just to win the query — strengthen the existing best fit
5. Deploy + wait 7-14 days for AI engines to re-crawl + re-rank

### Runbook: stale content past freshness rule

1. Check `data/snapshots/<date>/<site>/freshness.json`
2. For each stale route, decide:
   - **Refresh** — update content, redeploy (refreshes git timestamp)
   - **Archive** — page is no longer relevant; redirect or noindex
   - **Exempt** — change rule in `sites.config.ts` if "never stale by design"
3. Don't lazily bump timestamps. Real refresh means content review.

## Build sequence

### Week 1 — Substrate (must be right)

- [x] Repo scaffold with package.json, tsconfig, README, LICENSE, .gitignore
- [x] `sites/sites.config.ts` with all 6 sites
- [x] 6 sensors (psi, vercel, github, crawler, schema, freshness)
- [x] CLI with scan/status/audit/brief subcommands
- [x] Snapshot writer + finding appender
- [x] 8 judge prompts as Markdown
- [x] Daily brief synthesizer
- [x] Documentation core: ARCHITECTURE, PLAYBOOK, RUBRICS, QUICKSTART, SIS-INTEGRATION, 2026-BEST-PRACTICES

### Week 2 — Real value (next)

- [ ] Standalone judge runner (Anthropic API direct call)
- [ ] `ops.frankx.ai` Next.js dashboard reading JSON
- [ ] GitHub Actions cron daily 06:00 UTC
- [ ] Daily email brief via Resend
- [ ] axe-core integration for a11y-judge
- [ ] Search Console OAuth flow

### Week 3 — The AI moat

- [ ] AI citation probe (Perplexity API + manual SERP scrape for AIO/ChatGPT)
- [ ] Per-page screenshot diffs for design-judge
- [ ] SIS pattern recall in daily brief
- [ ] Slack/Discord alert routing for red findings
- [ ] Weekly retro synthesizer

### Week 4 — Polish + opt-in

- [ ] Tauri tray app (if pull is real)
- [ ] Public OSS release with cross-creator config docs
- [ ] Sentinel-MCP server with full tool surface

## Anti-patterns to avoid

- **Don't add a sensor before you need its judge.** Data without judgment is just noise.
- **Don't build alerts before 14 days of clean baselines.** False positives kill trust.
- **Don't build a UI before you've used the CLI for 2 weeks.** UI assumptions made without that experience are usually wrong.
- **Don't skip the freshness rules just because they're tedious.** Default `maxAgeDays: 60` for everything is the lazy answer that produces noise; site-specific rules are why this works.

## Glossary

- **Sensor** — code that pulls data from one source, returns JSON
- **Judge** — Markdown prompt + schemas that emits a verdict given inputs
- **Synthesizer** — code that aggregates judge outputs into briefs
- **Surface** — anything that reads the substrate to render (CLI, web, MCP, email)
- **SLO** — Service Level Objective; a numeric budget that defines "green"
- **Error budget** — accumulated time over SLO threshold, in 30-day window
- **Snapshot** — JSON file at `data/snapshots/<date>/<site>/<dimension>.json`
- **Finding** — JSON object representing one judge verdict, in JSONL stream
- **Brief** — Markdown rollup at `data/briefs/<date>.md`
