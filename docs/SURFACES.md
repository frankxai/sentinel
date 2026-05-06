# Surfaces

> Why Sentinel has multiple surfaces, when to use which.

The data layer is one folder of JSON. Surfaces are thin readers.

## CLI (primary)

`packages/cli/bin/sentinel.mjs` — Node.js, no build step.

**Best for:** scripting, cron, daily ritual, fast loops.

**Subcommands:**
- `scan` — run sensors, write snapshots
- `status` — quick portfolio overview from latest snapshots
- `audit` — run judges against snapshot
- `brief` — synthesize daily Markdown brief
- `sites` — list configured properties
- `doctor` — capability check + env health

## MCP server

`packages/mcp/sentinel-mcp.mjs` — exposes Sentinel state to other agents.

**Best for:** cross-repo glue. Claude Code in *any* of your repos can query Sentinel without shell-out.

**Tools:**
- `sentinel.status({ site? })` — current verdict per site
- `sentinel.findings({ site, since? })` — recent judge findings
- `sentinel.brief({ date? })` — Markdown brief
- `sentinel.history({ site, dimension, days? })` — time-series query

Configure in Claude Code's `~/.claude/mcp.json`:

```json
{
  "mcpServers": {
    "sentinel": {
      "command": "node",
      "args": ["C:/Users/frank/sentinel/packages/mcp/sentinel-mcp.mjs"]
    }
  }
}
```

## Web (`ops.frankx.ai`)

Next.js page in `frankx.ai-vercel-website` repo, reads JSON from a synced copy of `data/snapshots/`.

**Best for:** sharing status with team / clients, public-but-noindex'd portfolio overview.

**Implementation:** Server Component, no client JS, reads files at request time (or build time for static).

**Deploy:** when Sentinel writes new snapshots, the dashboard rebuilds via webhook (or reads on-demand).

The page already exists at `app/ops/sites/page.tsx` post-integration.

## Tauri tray (planned)

A small native binary that lives in your system tray.

**Best for:** always-running situational awareness without browser tab fatigue.

**What it does:**
- Polls `data/briefs/` for new files
- Native push notification when severity goes red
- Click → Markdown viewer of the brief
- Right-click → quick actions (open route in browser, dismiss alert)

**Why deferred:** Build it after 30 days of CLI usage. Tauri makes sense if you find yourself
asking the agent the same questions; but if your primary surface is "ask Claude in CC,"
you're already escaping the browser.

## Email brief (planned)

`packages/synthesizers/email-brief.mjs` — wraps daily-brief in an HTML email via Resend.

**Best for:** morning ritual, no app needed, archived in inbox forever.

**Setup:**
```env
RESEND_API_KEY=re_...
DAILY_BRIEF_TO=friemerx@gmail.com
```

GitHub Actions cron sends after the daily scan completes.

## Slack/Discord (planned)

Webhook fan-out for red findings only.

**Best for:** acute regressions you want pinged about, not noise.

**Routing rules:**
- Red verdict on flagship route → ping
- New finding type that didn't exist yesterday → ping
- Citation lost on top-3 target query → ping
- Everything else → daily brief only

## Claude chat (always available)

The `/sentinel` skill + slash command in any Claude Code session.

**Best for:** "ask the agent what to do next."

```
> /sentinel
[Sentinel surface in this session — uses MCP server when available, falls back to CLI shell-out]

> what's red?
[answers from latest snapshots]

> fix the inp regression on /papa
[Claude reads the perf-judge prompt + the cwv snapshot + the relevant component, proposes a fix]
```

This is the surface that makes Sentinel feel like an agency, not a dashboard.

## Surface decision matrix

| Surface | Cost to add | When it's right |
|---|---|---|
| CLI | done | always |
| MCP | done | as soon as 2+ Claude sessions need to query |
| Web | 1 day | when sharing publicly or wanting status badge |
| Email | 4 hours | as soon as cron is reliable |
| Slack/Discord | 4 hours | after 14 days of clean baselines |
| Tauri | 2-3 days | after 30 days of CLI use, if pull is real |
