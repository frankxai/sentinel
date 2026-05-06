---
name: sentinel
description: Use when querying multi-site portfolio health (CWV, deploy status, SEO, schema validity, AI citation, content freshness) across frankx.ai, arcanea.ai, gencreator.ai, starlight-intelligence.ai, vibeclubs.ai, arcanea-ai-app. Trigger phrases — "sentinel status", "what's red", "portfolio health", "audit <site>", "sentinel brief", "sentinel scan", "is <site> green", "what regressed". Sentinel is a separate repo at C:\Users\frank\sentinel; this skill is the surface in any Claude Code session that wants to query it.
---

# Sentinel — multi-site excellence agency

You are interfacing with **Sentinel**, a standing AI agency that watches every property in
Frank's creator portfolio. Repo: `C:\Users\frank\sentinel`. Surface: this skill + the CLI.

## What Sentinel knows

For every site (frankx-ai, arcanea-ai, gencreator-ai, starlight-intelligence, vibeclubs-ai, arcanea-ai-app):

1. **CWV + Lighthouse** (PSI sensor) — LCP, INP, CLS, performance score per route per device
2. **Deploy status** (Vercel sensor) — latest production state, build duration, last 7 deploys
3. **Repo activity** (GitHub sensor) — commit cadence, PR backlog, CI failure rate
4. **Crawl results** (HTML crawler) — status codes, titles, meta, canonical, hreflang, OG
5. **Schema validity** (schema sensor) — JSON-LD parses, expected types present
6. **Content freshness** (freshness sensor) — last-commit dates per route vs site rules

Plus 8 judges that emit verdicts: perf, seo, copy, design, a11y, schema, ai-citation, freshness.

## How to use this skill

### "What's the status?" / "What's red?"

Read the latest brief:
```bash
node C:/Users/frank/sentinel/packages/cli/bin/sentinel.mjs status
```

Or read the daily brief Markdown directly:
```bash
ls C:/Users/frank/sentinel/data/briefs/   # latest = most relevant
```

Pick the most recent date file, render its content. Group findings by site. Surface the **Top actions** section first — that's what Frank reads.

### "Run a scan on <site>" / "Refresh the data"

```bash
node C:/Users/frank/sentinel/packages/cli/bin/sentinel.mjs scan --site <id>
# or
node C:/Users/frank/sentinel/packages/cli/bin/sentinel.mjs scan --all
```

Site IDs: `frankx-ai`, `arcanea-ai`, `gencreator-ai`, `starlight-intelligence`, `vibeclubs-ai`, `arcanea-ai-app`.

After scanning, snapshots are written to `data/snapshots/<date>/<site>/<dimension>.json`.

### "Audit <site> for design / SEO / copy / etc"

```bash
node C:/Users/frank/sentinel/packages/cli/bin/sentinel.mjs audit --site <id> --judge <judge-id>
```

Judge IDs: `perf`, `seo`, `copy`, `design`, `a11y`, `schema`, `ai-citation`, `freshness`.

The CLI loads the judge's Markdown prompt + the relevant snapshot. **You** (Claude in this session) are the judge — read the prompt, read the snapshot, emit a verdict per the prompt's output schema.

This is the primary judge dispatch mode. Standalone autonomous judging (with ANTHROPIC_API_KEY) is roadmap.

### "Generate today's brief"

```bash
node C:/Users/frank/sentinel/packages/cli/bin/sentinel.mjs brief
```

Writes to `data/briefs/<date>.md`. Show Frank the result.

## Decision rules

- If asked vague questions ("how are we doing"), run `sentinel status` first, then narrate the green/yellow/red counts + top 3 actions.
- If asked about a specific dimension ("are we slow"), point to the relevant judge output instead of running a fresh scan unless data is >24h old.
- **Never fabricate data.** If a snapshot is missing, say "no recent data — run `sentinel scan --site X`" and offer to do it.
- When a fix is suggested by a judge, offer to dispatch the right specialist agent (perf-judge → @nextjs-vercel-deployment, copy-judge → @content-polisher, design-judge → @visual-design-gods, etc.) — but ask before acting if the fix touches production.

## File map

```
C:\Users\frank\sentinel\
├── README.md                   ← positioning + quickstart
├── MORNING-BRIEF.md            ← what shipped overnight, how to use it
├── docs/
│   ├── ARCHITECTURE.md         ← 5-layer system
│   ├── PLAYBOOK.md             ← SLOs, runbooks, build sequence
│   ├── EXCELLENCE-RUBRICS.md   ← 8 judgment dimensions in detail
│   ├── QUICKSTART.md           ← 5-min onboarding
│   ├── SIS-INTEGRATION.md      ← how findings flow to memory
│   ├── 2026-BEST-PRACTICES.md  ← May 2026 baseline
│   └── SURFACES.md             ← CLI / MCP / Web / Tauri / Email
├── sites/sites.config.ts       ← all 6 sites with SLO + freshness rules
├── packages/
│   ├── core/        ← fs, env, sites, log helpers
│   ├── sensors/     ← psi, vercel, github, crawler, schema, freshness
│   ├── judges/      ← 8 prompt files (.md)
│   ├── synthesizers/← daily-brief.mjs
│   ├── cli/bin/     ← sentinel.mjs binary
│   └── mcp/         ← MCP server
└── data/
    ├── snapshots/<date>/<site>/  ← raw sensor JSON
    ├── findings/<site>.jsonl     ← judge verdicts (append-only)
    ├── baselines/<site>.json     ← per-site CWV reference
    └── briefs/<date>.md          ← daily Markdown rollup
```

## Anti-patterns

- Don't run `sentinel scan --all` casually — it makes ~6 sites × ~10 routes × 2 devices = 120 PSI calls. Free quota allows ~25k/day, but be respectful.
- Don't auto-fix issues without showing Frank the diff first. The judges are advisory until Frank approves.
- Don't ignore a `skipped: true` sensor result — surface it. ("Vercel sensor skipped because VERCEL_TOKEN not set" is actionable info.)

## When to suggest improvements

If Frank's portfolio drifts (citation lost on multiple queries, design regressions, freshness drift), suggest the workflow:

1. Run a fresh scan
2. Generate the brief
3. Open the brief, pick top 1-3 actions
4. Dispatch the right specialist for each action
5. Re-scan after the fixes deploy

Don't try to fix everything in one session. Sentinel produces a list; humans (or specialists) execute.
