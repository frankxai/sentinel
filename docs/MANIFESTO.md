# The Sentinel Manifesto

> Most observability tools tell you what is. Sentinel tells you what's *not yet excellent.*

## What we believe

**The web has shifted.** In 2024, observability meant Lighthouse + uptime checks + maybe a Sentry dashboard. In 2026, that's necessary but not sufficient. The traffic moat is no longer "rank for the keyword" — it's "be cited by the AI engine that answered the question." The quality moat is no longer "ship fast" — it's "ship at a quality bar that compounds across years and surfaces."

**The old playbook breaks.** A creator with six properties (a personal hub, a brand site, a SaaS app, a music project, a research substrate, a community) cannot manually keep them all green. Hiring an agency to audit them quarterly is too slow. SaaS dashboards optimize for vendor lock-in, not creator sovereignty. Most teams end up with three tools, four blind spots, and zero compounding learning.

**There is a better pattern.** A standing AI agency you own, that watches your portfolio every day, judges every property against the standards *you wrote down*, accumulates pattern memory over time, and produces one Markdown brief you actually read.

That's Sentinel.

## What we believe in (and against)

### We believe data should be sovereign

Your snapshots, your findings, your briefs — they live in **your repo**, in **plain JSON and Markdown**. Diffable, greppable, free to host, free to fork, free to walk away with. No vendor lock-in. No "export your data" flow that produces a 47-page CSV. No SaaS dashboard that vanishes when the company pivots.

The data layer is one folder. The surfaces are thin readers. If you want to read your snapshots in a Tauri app, a Next.js dashboard, a Slack bot, or a CLI — Sentinel is fine with all of them.

### We believe judgment is the asset

Anyone can run Lighthouse. Few people have written down their excellence standards in machine-readable form. **You did.** `design.md`, `taste.md`, brand voice files, AEO checklists, freshness rules, SLO budgets — those are the rare thing.

Sentinel makes those standards *executable*. Every judge is a Markdown prompt + an input schema + a verdict schema. Anyone can read them. Anyone can fork them. Anyone can swap the LLM behind them.

### We believe in free-tier first

The default Sentinel install requires zero API keys. PageSpeed Insights gives you 25k requests/day free. GitHub gives you public-repo data without auth. Direct HTTP fetch + a 30-line head parser handles 90% of crawling. TLS sockets and DNS resolution are built into Node.

Paid tiers (Vercel API, GitHub PAT, Anthropic for autonomous judges) are *opt-in upgrades*, never required. Every sensor returns `{skipped, reason}` when its keys are missing — Sentinel runs degraded-but-useful on day one.

### We believe in compounding memory

Sentinel writes findings to durable JSONL streams. When SIS (Starlight Intelligence System) is wired in, those findings become long-term memory that surfaces patterns across months: *"this INP regression on /papa pattern-matches the March incident on /library — the fix was image format. Apply same fix?"*

Memory-without-judgment is just logs. Judgment-without-memory is just one-shot audits. The pairing is what creates compounding value.

### We believe in agentic, not dashboard

A dashboard is a passive surface. You go to it. You read it. You leave.

An agency is a *standing entity*. It watches while you sleep. It writes you a brief while you make coffee. It dispatches the right specialist when a finding has a known fix pattern. It doesn't ask permission for the easy stuff; it asks permission for the hard stuff.

The 2026 best practice is **CLI + MCP + chat-native**. The browser tab is the worst surface for this — it's where you go *to context-switch*, not to act. Sentinel's primary surface is the agent that already lives in your editor.

## What we are against

### We are against impressive-metrics theater

"60% reduction in route count" is meaningless if it broke 47 backlinks. "10x agents 100x productivity" is launch copy. Nobody runs their portfolio better because they have 99 agents — they run it better because they have *one agent that actually works*.

Sentinel optimizes for **outcomes** (sites green, content fresh, AI engines citing, deploys clean) — not for impressive numbers in the README.

### We are against lock-in disguised as best practice

You should be able to walk away from Sentinel in five minutes. Snapshots are JSON in a folder. Briefs are Markdown. Configs are TypeScript. The MCP server is one file. The CLI has six subcommands. Replace any of them with your own; the rest still works.

When something becomes load-bearing, it goes in `docs/` with the *why*. So that future-you (or a future maintainer) can decide whether to keep it.

### We are against AI-slop everything

The same brand-judge that catches "delve into" in your blog posts catches it in *Sentinel's own copy*. The same restraint test that calls out a generic gradient in your hero applies to the dashboard you're reading right now.

The system that judges excellence has to *be excellent*. We hold ourselves to it.

### We are against premature scale

We will not add a database before you need one. We will not build a Tauri app before you've used the CLI for thirty days. We will not deploy alerts before you have fourteen days of clean baselines. We will not publish to npm before the cron has been running on your portfolio for two weeks.

Excellence is built one stable layer at a time. Anti-fragility comes from foundations that don't move.

## What we promise

1. **Sentinel will run on free APIs by default.** Forever.
2. **Snapshots will live in your repo as JSON.** Forever.
3. **Judges will be Markdown prompts you can read and fork.** Forever.
4. **The CLI will work on Windows, Mac, Linux with Node 20+ alone.** Forever.
5. **No vendor SDK in the runtime.** The Anthropic client is 80 lines of fetch. The MCP server is 100 lines.
6. **No tracking, no telemetry-back-home, no analytics on the developer.** Sentinel never phones home.
7. **MIT license.** Forever.

## What we ask

If Sentinel finds real issues on your portfolio (it will), and you fix them — that's the win. We don't need a star on the repo, a tweet, or a commit-back. The fix being deployed is the proof.

If you build something on top of Sentinel — a custom judge, a new sensor, a creative surface — and it's good, we'd love to merge it. But we will not merge things that violate the principles above. The standard is the standard.

## What's next

This is v0.2. The morning brief in `MORNING-BRIEF.md` covers what's built and what's deferred. The `docs/PLAYBOOK.md` covers the build sequence.

We will not ship v1.0 until Sentinel has been running on Frank's six-property portfolio for sixty days, caught real regressions in production, accumulated enough SIS memory to surface patterns, and been forked by at least three other creators who report it caught issues their other tools missed.

Until then, this is a tool that works for one person, that you can fork and adapt for your portfolio, that we believe will become a category in two years.

— Frank Riemer + Claude Opus 4.7
   2026-05-07
