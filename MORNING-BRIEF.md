# Sentinel — Morning Brief (v0.2)

> Welcome. I built this overnight + worked through the day. Here's what's here, what it does, and how to use it.

## What changed in v0.2

Phase A through F shipped on top of v0.1:

- **Autonomous judge runner** — `sentinel audit --site X --autonomous` actually calls Claude (Sonnet 4.6 default) with prompt caching + cost telemetry. Before this, judges existed only as Markdown prompts.
- **6 new sensors** — sitemap, robots (with 16 AI-bot directive tracking), TLS, DNS (with HTTP-fallback when resolver fails), og-quality (duplicate-image detection), internal-links (orphan + hub graph)
- **Regression detection** — daily brief now compares today vs 7-day baseline median. Surfaces metric regressions, newly-broken routes, and wins separately from absolute findings.
- **Sparkline trends** — 7-day mini-charts in the brief per-site (LCP, INP, performance score)
- **33 tests, all passing** — Node `node:test` runner, no deps. `npm test` runs in <2s.
- **OSS launch polish** — MANIFESTO, CONTRIBUTING, CODE_OF_CONDUCT, ISSUE_TEMPLATE, VISUAL-IDENTITY, .editorconfig, .npmignore, polished README.
- **Cost telemetry** — every judge run records token cost to `data/costs/<date>.jsonl`, shown in brief.

### Before / after

| | v0.1 | v0.2 |
|---|---|---|
| Sensors | 6 | 12 |
| Judges | 8 prompts | 8 prompts + autonomous runner |
| Tests | 0 | 33 |
| Brief sections | 6 | 11 (added trends, regressions, sitemap, robots, OG, links) |
| Cost transparency | none | per-judge USD + cache-hit rate |
| OSS-ready | partial | ship-ready |



## Where it lives

```
C:\Users\frank\sentinel\          ← The system itself
C:\Users\frank\FrankX\app\ops\sites\page.tsx   ← Dashboard surface in FrankX
C:\Users\frank\FrankX\.claude\skills\sentinel.md     ← /sentinel skill (this session has it)
C:\Users\frank\FrankX\.claude\commands\sentinel.md   ← /sentinel slash command
```

Initial commit on the new repo: `b1ac226`.
Branch: `main` (no remote yet — `gh repo create` is your call).

## What I built

**Sentinel** — a standing AI agency for your creator portfolio. Five layers, one substrate, many surfaces.

```
SUBSTRATE      sites/sites.config.ts + data/snapshots + data/findings + SIS hooks
SENSORS        psi · vercel · github · crawler · schema · freshness
JUDGES         perf · seo · copy · design · a11y · schema · ai-citation · freshness
SYNTHESIZERS   daily-brief (weekly-retro + alerts queued)
SURFACES       CLI · MCP · /ops/sites · /sentinel skill · GitHub Actions cron
```

### Six sites configured

| ID | Host | Tags |
|---|---|---|
| `frankx-ai` | frankx.ai | flagship, public, multilingual |
| `arcanea-ai` | arcanea.ai | public, mythology |
| `gencreator-ai` | gencreator.ai | public, commercial |
| `starlight-intelligence` | starlight-intelligence.ai | public, oss, substrate |
| `vibeclubs-ai` | vibeclubs.ai | public, events |
| `arcanea-ai-app` | arcanea-ai-appx.vercel.app | app, multi-agent, private |

Each site has its own SLO budget, freshness rules, target queries, and brand-standard pointers in `sites/sites.config.ts`.

### Eight judgment dimensions

| Dimension | Standard source |
|---|---|
| Engineering performance | per-site SLO budgets (LCP, INP, CLS, perf score, TBT) |
| SEO + AEO | AEO checklist + schema rules |
| Copy quality | brand voice + AI-slop refusal list |
| Design quality | `design.md` tokens + `taste.md` restraint |
| Accessibility | WCAG 2.2 AA |
| Structured data | Schema.org + Google Rich Results |
| AI engine citation | per-site target query bank (Perplexity, AIO, ChatGPT, Claude) |
| Content freshness | per-site `maxAgeDays` rules |

Each judge is a Markdown prompt in `packages/judges/`. You (Claude in any session) execute them by reading the prompt + the relevant snapshot + emitting a verdict per the prompt's output schema.

## What it found on first run

I ran a real scan against all 6 sites. Here's the brief:

```
Portfolio: 6 sites monitored
🔴 3 red · 🟡 3 yellow · 🟢 0 green

Top actions:
1. Arcanea — /manifesto returns 404
2. Arcanea — /realms returns 404
3. VibeClubs — /clubs returns 404
4. VibeClubs — /sessions returns 404
5. FrankX — /os returns 404
```

Full brief at `data/briefs/2026-05-06.md`.

These are real production findings on first scan. Some are scaffold-stage sites (vibeclubs probably), but `/os` returning 404 on FrankX is news worth checking — that's listed in your sites.config.ts as a critical route, and it's a deep-dive surface I helped build last week.

**Starlight Intelligence** had `0/4 routes 200` — likely a DNS or wrong-host issue. Worth verifying.

## How to use it tomorrow morning

### Quick portfolio glance (10 seconds)

```bash
cd C:\Users\frank\sentinel
node packages/cli/bin/sentinel.mjs status
```

Or in any Claude Code session: `/sentinel status`.

### Read today's brief

```bash
node packages/cli/bin/sentinel.mjs brief
```

Or just open `data/briefs/<today>.md` in your editor.

### Refresh the data

```bash
node packages/cli/bin/sentinel.mjs scan --all
# Or one site:
node packages/cli/bin/sentinel.mjs scan --site frankx-ai
# Or specific sensors:
node packages/cli/bin/sentinel.mjs scan --site frankx-ai --sensors psi,crawler
```

The full PSI scan (all 6 sites × 10 routes × 2 devices) takes ~10 minutes — free PSI quota easily covers it daily.

### Run a judge

Inside a Claude Code session in this repo:

```
/sentinel audit frankx-ai seo
```

The CLI loads the `seo-judge.md` prompt + the latest crawl + schema snapshots. Claude (this session) reads them and emits the verdict per the prompt schema. For autonomous judging without a Claude session, set `ANTHROPIC_API_KEY` and call the standalone runner (roadmap, ~1 day to wire).

### View on the web

`/ops/sites` page is wired into FrankX. Run:

```bash
cd C:\Users\frank\FrankX
npm run dev
# open http://localhost:3000/ops/sites
```

The page is `noindex`'d by default. Color-graded cards per site, embedded brief, no client JS. Live data comes from `data/observability/sentinel/` which `scripts/sync-from-sentinel.mjs` populates.

To deploy to production: just run the sync script before a normal FrankX deploy.

## How to make this real

### Step 1 — Make it sovereign (5 minutes)

```bash
cd C:\Users\frank\sentinel
gh repo create frankxai/sentinel --public --source=. --push
```

(Public is my recommendation — Library OS / SIS pattern. Goes private easily if you change your mind.)

### Step 2 — Wire the daily cron (10 minutes)

The workflow at `.github/workflows/sentinel-daily.yml` runs daily at 06:00 UTC. Add these GitHub Secrets to the new repo:

| Secret | Purpose | Optional? |
|---|---|---|
| `VERCEL_TOKEN` | Deploy telemetry | Yes (degrades gracefully) |
| `VERCEL_TEAM_ID` | Team scope | Only if team-scoped |
| `GH_PAT_FOR_SENTINEL` | PR + CI data | Yes (rate-limited otherwise) |
| `PSI_API_KEY` | Raises PSI quota | Yes |
| `ANTHROPIC_API_KEY` | Autonomous judging | Yes (manual judging works without) |

Once secrets land, the cron commits snapshots to `main` daily.

### Step 3 — Wire the dashboard (15 minutes)

The `/ops/sites` page in FrankX already exists and renders correctly with the synced data. To see it on `frankx.ai`:

```bash
cd C:\Users\frank\FrankX
node ../sentinel/scripts/sync-from-sentinel.mjs --target .
# Then deploy FrankX as usual
```

Or wire the sync into FrankX's pre-deploy step (one line in your deploy script).

### Step 4 — Wire the MCP server (5 minutes)

Add to your global `~/.claude/mcp.json`:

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

After Claude Code restart, any session in any repo can call `sentinel.status`, `sentinel.brief`, `sentinel.history`, etc.

### Step 5 — Open-source the package (1 day)

This is the "could become own GitHub repo and product" you asked for. Steps:

1. Polish `README.md` with a few screenshots of the brief / dashboard
2. Add `docs/CROSS-CREATOR-CONFIG.md` (how a creator with different sites configures their own version)
3. Publish to npm as `@frankxai/sentinel`
4. Write a launch blog post on frankx.ai
5. Submit to Product Hunt + AI engineering newsletters

I left this as a deliberate decision for you — it's a 1-day push, not an overnight one.

## What's intentionally not built yet

| Thing | Why deferred |
|---|---|
| Standalone autonomous judging | Needs `ANTHROPIC_API_KEY` flow + cost telemetry. ~1 day. |
| AI citation probe | Needs Perplexity API key + scrape harness for AIO. ~1 day. |
| Visual regression diffs | Needs screenshot capture + diff lib. ~1 day. |
| Tauri tray app | Premature — use the CLI for 30 days first. |
| Email brief via Resend | Easy add — but cron isn't running yet. |
| Slack/Discord alerts | Premature — need 14 days of clean baselines first. |
| SIS write integration | Needs SIS MCP server reachable — wiring is roadmap. |
| Weekly/monthly retros | Wait for 7+ days of data first. |

Each one has a one-paragraph spec in `docs/PLAYBOOK.md` under "Build sequence."

## What I want you to verify

1. **Open the brief** — `data/briefs/2026-05-06.md`. Are the 404s on `/os`, `/start-here`, `/build` real news, or were these expected/wrong-config? If they're wrong config, edit `sites/sites.config.ts` to remove them from `criticalRoutes`.

2. **Try the CLI** — `node packages/cli/bin/sentinel.mjs help` — see the surface.

3. **Try the skill** — in this Claude Code session, type `/sentinel status`. The skill is registered.

4. **Open `/ops/sites` in dev** — `npm run dev` in FrankX, navigate to `/ops/sites`, see the dashboard with real data.

5. **Read the architecture doc** — `docs/ARCHITECTURE.md` is 5 minutes. The 5-layer mental model is what makes everything else extensible.

## Why this is different from a dashboard

A dashboard is a passive surface that shows you data.

Sentinel is a **judging system** — it compares measured reality against the standards *you wrote down* (`design.md`, `taste.md`, brand voice, freshness rules, SLO budgets) and emits verdicts with remediation actions.

The judges are the asset, not the sensors. Anyone can hit PSI's API. Few people have written down their excellence standards in machine-readable form. You did. Sentinel makes those standards *executable*.

When SIS integration ships, every finding becomes durable memory. Then the system stops being a dashboard and starts being an agency — pattern recall, contradict/confirm, cross-site correlation, predictive flags. That's the moat.

## What I suggest you do today

In priority order:

1. **Verify the 404 findings** are real or config errors (15 min) — fix or update `sites.config.ts`
2. **`gh repo create frankxai/sentinel --public`** + add secrets (15 min) — get the cron running
3. **Wire MCP server** to global Claude Code config (5 min) — unlocks cross-repo queries
4. **Run a full PSI scan** — `sentinel scan --all` and let it cook for ~10 min — gives you real CWV for the brief tomorrow
5. **Read** `docs/EXCELLENCE-RUBRICS.md` — it's the soul of what Sentinel actually measures

Total: ~1 hour. After that it's just running daily and reading the brief.

---

I built this assuming you'd want it to outlive any single session — every file is documented, every decision has a `Why` section, the architecture is a 5-layer model that any other engineer could extend.

If you want this OSS'd as a real product (the "could become own GitHub repo and product" thing you asked about), the answer is yes — and Step 5 above is the lightest path. Don't do it before the cron has been running for 14 days though. Real screenshots of real findings on real portfolios beats any "10x agents 100x productivity" launch copy.

— built overnight 2026-05-06 → 2026-05-07 (v0.1: scaffold + first scan)
— hardened through the day 2026-05-07 (v0.2: autonomous runner + 6 new sensors + regression detection + tests + OSS polish)
   Sentinel v0.2 · ready to `gh repo create frankxai/sentinel --public`
