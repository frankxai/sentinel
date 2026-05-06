# Sentinel — Quickstart

> Five minutes to first scan.

## Prerequisites

- Node.js 20+
- A site you want to monitor (any URL — public is enough for v0.1)
- Optional: API tokens for Vercel + GitHub for richer telemetry

## Install

```bash
git clone https://github.com/frankxai/sentinel.git
cd sentinel
cp .env.example .env
# (fill in what you have, skip the rest — Sentinel runs degraded-but-useful)
npm install   # (no required runtime deps for v0.1; install only adds @modelcontextprotocol/sdk)
```

## First scan

```bash
# 1. Verify capabilities
node packages/cli/bin/sentinel.mjs doctor

# 2. List configured sites (frankx-ai, arcanea-ai, gencreator-ai, ...)
node packages/cli/bin/sentinel.mjs sites

# 3. Scan one site (free PSI works without any keys)
node packages/cli/bin/sentinel.mjs scan --site frankx-ai

# 4. See the result
node packages/cli/bin/sentinel.mjs status

# 5. Synthesize a daily brief
node packages/cli/bin/sentinel.mjs brief
```

If you've installed globally (`npm install -g .`), use `sentinel` directly.

## Adding a new site

Edit `sites/sites.config.ts`, add an entry following the `SiteConfig` schema. Then:

```bash
# Regenerate the JSON mirror used by the runtime loader
node scripts/sync-sites.mjs

# Scan the new site
sentinel scan --site <new-id>
```

## Getting API keys (optional, but unlocks more)

### Vercel token (deploy telemetry)

1. https://vercel.com/account/tokens
2. Create token with `Read` scope on the team you deploy from
3. Paste into `.env` as `VERCEL_TOKEN`
4. If team-scoped, also set `VERCEL_TEAM_ID`

### GitHub token (PR + CI data)

1. https://github.com/settings/tokens (classic, recommended)
2. Scopes: `repo` (private) or `public_repo` (public only)
3. Paste into `.env` as `GITHUB_TOKEN`

### PageSpeed Insights API key (raises quota)

Free tier (no key) = 25k requests/day total. With key = 25k/100sec.

1. https://console.cloud.google.com/apis/credentials
2. Create API key
3. Restrict to PageSpeed Insights API
4. Paste into `.env` as `PSI_API_KEY`

### Anthropic API key (autonomous judges)

1. https://console.anthropic.com/
2. Create key
3. Paste into `.env` as `ANTHROPIC_API_KEY`

Without this key, judges are dispatched from inside Claude Code (mode #1 in `ARCHITECTURE.md`).
With it, judges can run autonomously via cron.

### Search Console (query data)

OAuth flow — see `docs/GSC-OAUTH-SETUP.md` (roadmap).

## Daily workflow

### From Claude Code

In any Claude Code session in any of your repos:

```
/sentinel status              → quick portfolio check
/sentinel brief               → today's full brief
/sentinel audit frankx-ai     → run all judges on FrankX
/sentinel scan --all          → fresh scan of every site
```

The `/sentinel` command is wired in `~/.claude/commands/sentinel.md`.

### From terminal

```bash
sentinel scan --all     # daily, before coffee
sentinel brief          # produces data/briefs/YYYY-MM-DD.md
sentinel status         # quick check anytime
```

### From cron (GitHub Actions)

`.github/workflows/sentinel-daily.yml` runs daily at 06:00 UTC.
It scans all sites, produces the brief, commits the snapshot.
The repo's git history *is* the time-series — diff `data/briefs/2026-05-07.md` against `2026-05-06.md` to see what changed.

## Deploying the dashboard

The web surface at `ops.frankx.ai` reads `data/snapshots/` directly. To deploy:

1. Add `app/ops/sites/page.tsx` to `frankx.ai-vercel-website` (already wired by the FrankX integration)
2. The page imports from `@frankxai/sentinel-data` (a tiny package that wraps the snapshot reader)
3. Deploy `frankx.ai-vercel-website` as usual

Or fork the page template into your own creator site.

## What if I only have one site?

Sentinel works fine with one site in `sites.config.ts`. Most of the value (sensors, judges, briefs)
applies just as much to a single property. The "portfolio" framing is just the natural extension.

## What if I don't use Vercel?

The Vercel sensor will skip cleanly. PSI, crawler, schema, GitHub, freshness all still run.
You lose deploy-state and build-duration telemetry — that's the main cost.

Roadmap: Cloudflare Pages and Netlify sensors with the same shape.

## Where do snapshots live?

`data/snapshots/<YYYY-MM-DD>/<site-id>/<dimension>.json`

Example after scanning frankx-ai today:

```
data/snapshots/2026-05-07/frankx-ai/cwv.json
data/snapshots/2026-05-07/frankx-ai/deploys.json
data/snapshots/2026-05-07/frankx-ai/repo.json
data/snapshots/2026-05-07/frankx-ai/crawl.json
data/snapshots/2026-05-07/frankx-ai/schema.json
data/snapshots/2026-05-07/frankx-ai/freshness.json
```

These are intentionally git-tracked. Diffing across days is your time-series query layer.

## Where do briefs live?

`data/briefs/<YYYY-MM-DD>.md` — one Markdown file per day.

Read in your terminal, commit to git, render on the dashboard, email yourself —
they're plain Markdown.

## Help

- `sentinel help` — usage
- `sentinel doctor` — capability check
- Issues: https://github.com/frankxai/sentinel/issues
