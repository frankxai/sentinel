# 2026 best practices baseline

> What "May 2026 best practice" means, baked into Sentinel.

## The web has shifted

The 2024 stack assumed:
- Google was the search engine
- Lighthouse + Core Web Vitals were the quality bar
- React Server Components were emerging
- AI-generated content was novel

The 2026 stack assumes:
- Google is *one* search engine; Perplexity, ChatGPT search, Claude, AI Overviews together drive 30–50% of high-intent traffic
- Vercel Speed Insights RUM is the source of truth for CWV; PSI is for synthetic + Lighthouse scores
- INP replaced FID (March 2024); now stable
- Server Components are default; client components are explicit opt-out
- AI content is a saturation problem; *un-AI-shaped* content is the differentiator

## What Sentinel bakes in

### 1. INP, not FID

Lighthouse 12+ reports INP. Sentinel reads INP from PSI's field data first (CrUX RUM), falls back to lab `interaction-to-next-paint` audit. We never report FID.

### 2. AI engine citation as a first-class metric

Most observability tools report rankings. Sentinel adds **citation tracking** across:
- Perplexity (citations array in answer)
- Google AI Overviews (sources cited under answer)
- ChatGPT search (citation list)
- Claude (when web search enabled)

The `ai-citation-judge` runs a fixed query bank weekly per site. This is the moat.

### 3. Vercel Fluid Compute defaults

Sentinel's sensors run on Vercel Fluid Compute when scheduled remotely. Why:
- Reuses function instances across concurrent requests (much smaller cold start)
- Full Node.js (no edge-only constraints)
- Same regions, same price as Edge Functions
- Graceful shutdown + request cancellation

Don't write Edge Functions in 2026 — Fluid Compute supersedes them.

### 4. Schema-rich content as table stakes

Google penalizes *missing* schema for AI Overview eligibility. Sentinel's `schema-judge` enforces:
- BreadcrumbList on every non-root page (not optional)
- FAQPage where Q&A pattern naturally fits (huge AIO leverage)
- Article + datePublished + author on every article
- Quotation with @id for cite-able lines (Library OS pattern)
- Speakable on hero summaries (voice assistant friendly)

### 5. Multi-language hreflang correctness

Frank has DE/EN/RU/HR. Sentinel validates:
- All language variants exist for each route
- Hreflang reciprocity (de page links back to en that links to it)
- `<html lang>` matches the variant
- `alternate` href matches actual reachable URL

### 6. RUM > synthetic for CWV verdicts

Synthetic (Lighthouse run on a clean machine) catches regressions in CI but misses real-world.
RUM (CrUX or Vercel Speed Insights) shows what users actually experience.

Sentinel's `perf-judge` weights field data 2x lab data when both are available.

### 7. Bundle size budget per route

CWV regressions often trace to bundle bloat — but bundle size is rarely *budgeted* explicitly.
Sentinel tracks first-byte-shipped per route and flags > 25% week-over-week growth.

(Roadmap — `perf-judge` v2 reads `next build` output.)

### 8. Vercel BotID separation

Vercel BotID lets you separate human RUM from bot RUM. Without this, CWV looks worse than it is
(crawlers report poor performance because they don't run JS, but they affect aggregate).

Sentinel's PSI sensor preferentially reads CrUX field data which already filters bots; for
Vercel Speed Insights RUM (when wired), apply BotID filter explicitly.

### 9. AI Gateway for judge calls

When judges run autonomously, they call Claude through Vercel AI Gateway:
- Token + cost telemetry per judge
- Provider failover (Claude → Sonnet → Opus on rate limit)
- Zero data retention enforcement
- Prompt cache shared across judge invocations

Use plain `"provider/model"` strings via the Gateway. Don't import provider-specific SDKs.

### 10. MCP-first cross-repo

Sentinel exposes itself as `@frankxai/sentinel-mcp`. Any agent in any of your other repos
(FrankX, Arcanea, GenCreator, etc.) can query Sentinel state without subprocess shell calls.

This is the cross-repo glue. In 2024 you'd hit a REST endpoint; in 2026 you connect MCP.

### 11. Visual regression diffs per deploy

Catch silent design regressions ("hero changed without anyone noticing").
Roadmap: integrate Chromatic-style screenshot diffing into the daily scan.

### 12. Server-component bundle budgets

RSC regressions are silent until they bite. Sentinel tracks bytes-shipped per route in production
and alerts when a route's payload jumps 25%+ vs baseline. (Roadmap.)

### 13. Cache hit rate per route

Vercel exposes cache analytics. Sentinel reads:
- Edge cache hit rate per route (target: >80% for static, >50% for ISR)
- Function invocation duration p95 per route
- Prerender vs runtime ratio

(Roadmap — depends on Vercel Insights API access.)

### 14. Streaming bundle measurement

Stream + Suspense reduce LCP but can mask INP issues. Sentinel measures both:
- LCP (when does *something* paint)
- TTI proxy via INP (when can users *interact*)

### 15. Real device, not just emulated

Lighthouse mobile-emulated lies about INP on cheap devices. PSI CrUX field data is real-device data.
When CrUX has data, trust it; when not, mark verdict as "synthetic-only" and downgrade confidence.

## What we explicitly don't do

- **Don't recreate Vercel Analytics or Speed Insights** — they exist, Sentinel reads them
- **Don't run our own Lighthouse** — PSI API is free up to 25k/day
- **Don't run our own error tracker** — Sentry / Vercel Observability already do this
- **Don't build a custom rank tracker** — Search Console for Google; manual probes for AI engines
- **Don't optimize for impressive metrics** — optimize for actual outcomes

## When 2026 best practice changes

When something here goes stale (e.g., a metric is replaced, a Vercel product deprecates,
a new AI engine becomes citation-worthy), update this file *and* the relevant judge prompt.

The judge prompts are the active enforcement; this file is the rationale layer.
