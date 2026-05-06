# Sentinel — Excellence Rubrics

> The standards Sentinel measures against. The judgment is what makes this an agency, not a dashboard.

## The eight dimensions

| # | Dimension | Judge | Standard source | Why it matters |
|---|---|---|---|---|
| 1 | Engineering | `perf` + repo health | SLO budgets + CI | Quality compounds; latency loses customers |
| 2 | SEO | `seo` | AEO checklist | Discovery in 2026 = traditional + AI engines |
| 3 | Copy | `copy` | Brand voice + AI-slop list | First-impression trust |
| 4 | Design | `design` | `design.md` + `taste.md` | Restraint signals craft |
| 5 | Accessibility | `a11y` | WCAG 2.2 AA | Legal + ethical + moral |
| 6 | Structured data | `schema` | Schema.org + Rich Results | AI engines parse this first |
| 7 | AI engine citation | `ai-citation` | Per-site target query bank | The 2026 traffic moat |
| 8 | Content freshness | `freshness` | Per-site `freshnessRules` | Stale signals abandonment |

## Rubric — Engineering excellence

### What "green" looks like

- **All critical routes hit SLO** for LCP, INP, CLS, Performance score on mobile + desktop
- **Production deploy READY** in latest scan, no recent failures
- **Build duration stable** week over week (no slow creep)
- **CI failure rate < 5%** over 7 days
- **No outstanding PRs older than 14 days** without explicit "in progress" status

### Common failure modes

- INP regression after adding a heavy client component → server-component-first instinct missing
- LCP regression after adding a hero image → format/size not optimized, missing `priority` flag
- Build duration creep → cache misconfigured, accidental dev dependency in prod, large new asset
- CI flakes → likely missing test isolation, or external API timeout in tests

## Rubric — SEO excellence (AEO-shaped)

The ground has shifted. SEO in May 2026 means:

- **Traditional ranking** still matters (Google blue links: 50% of traffic)
- **AI Overview eligibility** matters more (LLM-curated answers: 30%)
- **Direct AI citation** matters most (Perplexity / ChatGPT search / Claude: 20% and growing)

### What "green" looks like

- Title 30–65 chars, includes target intent, unique across routes
- Meta description 70–160 chars, distinct, action-oriented
- One H1, distinct from title
- H2s are *questions* on at least 50% of long-form pages (AEO heuristic)
- TL;DR-shaped opener within first 100 words on guide content
- FAQPage schema on at least 30% of routes (highest AI Overview leverage)
- Article + BreadcrumbList schema on every article-shaped route
- Open Graph: title, description, image, type all present
- Hreflang complete + reciprocal for multi-language
- Canonical present, points to self (or correct alt-host)

### Common failure modes

- Stuffing keywords into title (AI engines penalize, humans bounce)
- Generic "Welcome to" / "Home" titles
- Missing FAQPage where it would naturally fit (any page with 3+ Q&A patterns)
- Hreflang missing reciprocity (de page links to en, en doesn't link back)
- Schema present but invalid (broken `@type`, missing required fields)

## Rubric — Copy excellence

The standard is voice. Voice is consistency + restraint + specificity.

### What "green" looks like

- Zero AI-slop phrases (see `copy-judge.md` banned list)
- Brand voice consistent across pages (technical-precise on FrankX, mythological-poetic on Arcanea, etc.)
- Concrete numbers + named tradeoffs in claims ("60% reduction in build time, but 2 days of refactoring") instead of vague superlatives
- No emoji bullets in body copy (header decoration OK, content noise not)
- Headings tell a story when read alone
- First sentence per section sets up the section's value prop

### Common failure modes

- "Delve into / dive into" appearing more than once across the site
- Spiritual language leaking into FrankX brand pages (it belongs in Arcanea / contemplative routes only)
- Vague superlatives without evidence ("revolutionary", "game-changing")
- Filler agreement ("absolutely", "certainly")
- Headings that don't signal content ("Overview", "Introduction", "More information")

## Rubric — Design excellence

Restraint over abundance. Tokens over custom values. Show, don't decorate.

### What "green" looks like

- All colors from `design.md` palette; custom hex values are flags
- Type scale uses ≤4 sizes per page
- One clear primary action per viewport
- Whitespace generous (line-height 1.55–1.7 for body, 1.1–1.25 for display)
- Images are real photography or vector — not AI-default-style
- Iconography from one library, one weight
- Motion is meaningful (hover, focus, reveal) — never decorative parallax / autoplay

### Common failure modes (AI-slop tells)

- Purple-to-pink gradients on every hero
- Glassmorphic cards everywhere (originally a 2022 trend, now AI-default)
- Stock-AI-illustration heroes (you can spot them — generic geometric, vibrant gradient)
- Particle backgrounds without purpose
- Neon glow overlays
- Generic "developer dashboard" aesthetic on non-technical sites

## Rubric — Accessibility excellence

WCAG 2.2 AA is the floor, not the ceiling.

### What "green" looks like

- PSI Accessibility score ≥ 95 on all critical routes
- Zero blocker-impact axe-core findings
- Color contrast ≥ 4.5:1 (text), 3:1 (UI components), measured
- Keyboard reachable: every interactive element, no traps
- Visible focus indicator ≥ 2px, not just color change
- Touch targets ≥ 44×44px (WCAG 2.2)
- Lang attribute on `<html>`
- Form labels associated, not just placeholders
- Headings in order (no h1 → h3 jumps)
- prefers-reduced-motion respected

### Common failure modes

- Light gray placeholder used as body text (contrast fail)
- Custom button without keyboard handlers
- Focus ring removed via `:focus { outline: none; }` without replacement
- Image with `alt=""` for content (decorative is OK with empty alt; content is not)
- Form input with no label or `aria-label`

## Rubric — Structured data excellence

This is the layer most teams under-invest in. AI engines parse it first.

### What "green" looks like

- Every flagship route has schema appropriate to its type
- All JSON-LD parses as valid JSON
- All `@type` values are recognized Schema.org types
- All required fields per type are present
- BreadcrumbList on every non-root page
- FAQPage on guide / tutorial / product / library pages where Q&A pattern naturally fits

### Common failure modes

- `BreadcrumbList` items missing `position`
- `Article` missing `datePublished` or `author`
- `FAQPage.mainEntity` array empty or wrong shape
- Multiple `WebSite` schema blocks on one page
- `@graph` with circular `@id` references

## Rubric — AI engine citation excellence

The 2026 traffic moat. Most creators don't measure this. You should.

### What "green" looks like

- 80%+ of `targetQueries` get cited in 2+ of 4 engines (Perplexity, AIO, ChatGPT, Claude)
- Brand named in answer body even when not cited (positive recognition)
- Sentiment neutral or positive across engines
- Citation rank ≤ 3 for high-intent queries

### Common failure modes

- Page content optimized for traditional SEO but not AI-shaped (long titles, no Q&A structure)
- Missing FAQ schema (largest AIO eligibility miss)
- Brand framing weak (engine cites the page but doesn't name the brand)
- Negative sentiment in some engine (rare but flag for manual review)

## Rubric — Content freshness excellence

Stale content signals abandonment. AI engines penalize. Humans bounce.

### What "green" looks like

- All routes within their per-site `freshnessRules` budget
- Foundational documents tagged `maxAgeDays: null` and exempt from staleness
- High-traffic stale routes refreshed first (when GSC data available)

### Common failure modes

- Catch-all rule applied to /research/ where 30d is the right budget
- Foundational docs (memorials, canonical specs) without `maxAgeDays: null` exemption
- Lazy timestamp bumps (re-deploy without content change) — this is a bug pattern
- Stale routes that are also entry points (highest impact)

## Aggregation

Sentinel computes a portfolio-level grade by:

1. Per-site verdict = worst dimension verdict (red dominates yellow dominates green)
2. Portfolio verdict = aggregation of site verdicts, weighted by `tags` (flagship gets 2x weight)
3. Trend = direction of change vs last 7 days (improving / stable / declining)

The brief surfaces all three so you can see *current state* + *trajectory* in one glance.
