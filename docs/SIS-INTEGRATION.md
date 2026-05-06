# Sentinel ↔ SIS Integration

> Why Sentinel without SIS is a fancy cron job, and how SIS makes it accumulate.

## The pairing

```
sensor → judge → finding ──┬──> data/snapshots/   (point-in-time fact)
                           └──> SIS via MCP       (durable memory + relationships)
                                  │
                                  ▼
                      ReasoningBank pattern learning
                                  │
                                  ▼
              "This INP regression on /papa pattern-matches the
               March incident on /library — fix was image format.
               Should I open the PR?"
```

Memory-without-judgment is just logs. Judgment-without-memory is just one-shot audits.
The pairing is what creates compounding value.

## What gets written to SIS

Each judge finding becomes a typed SIS entry:

| Judge finding | SIS entry type | Lifecycle |
|---|---|---|
| `perf-judge` red verdict | `regression` | Lives until measured value returns to budget |
| `perf-judge` green wins | `improvement` | Stored, surfaces in retro |
| `seo-judge` finding | `audit-finding` | Cleared on confirmed fix |
| `copy-judge` AI-slop hit | `audit-finding` | Cleared on text update |
| `ai-citation-judge` query loss | `citation-snapshot` | Time-series, never cleared |
| `freshness-judge` stale route | `audit-finding` | Cleared on commit |
| Daily brief verdict | `daily-brief-snapshot` | Stored as a single record per day |

## Schema for SIS entries

```json
{
  "type": "audit-finding",
  "subject": "frankx-ai/papa/perf",
  "judge": "perf",
  "site": "frankx-ai",
  "route": "/papa",
  "severity": "yellow",
  "metric": "inp",
  "measured": 240,
  "budget": 200,
  "headline": "INP regressed +40ms on /papa",
  "remediation": "Reduce client component bundle on hero — likely candidate: InteractivePiano",
  "snapshot_ref": "data/snapshots/2026-05-07/frankx-ai/cwv.json",
  "first_seen": "2026-05-07T06:00:00Z",
  "last_seen": "2026-05-07T06:00:00Z"
}
```

## How write happens

Sentinel uses the SIS MCP server to write entries. Configuration:

```env
SIS_ROOT=/path/to/Starlight-Intelligence-System
```

When SIS_ROOT is set, every judge verdict appends:

```js
await sisMcp.append_entry({
  type: 'audit-finding',
  subject: `${site}/${route}/${dimension}`,
  body: JSON.stringify(finding),
  refs: [snapshotPath],
});
```

When unset, findings only land in `data/findings/<site>.jsonl` locally. Sentinel still works.

## How read happens (the value)

When a new finding lands, Sentinel can search SIS for related history:

```js
const past = await sisMcp.search({
  type: 'audit-finding',
  subject_prefix: `${site}/`,
  metric: finding.metric,
  since: '90 days ago',
});
```

The synthesizer enriches the brief with recall:

> 🟡 INP regression on `/papa` (240 vs 200ms budget)
>
> **Pattern recall:** Same regression occurred 2026-03-15 on `/library/atomic-habits`.
> Fix at the time was switching hero image from PNG to AVIF + adding `priority` flag.
> Apply the same fix? [open PR]

This is where the system stops being a dashboard and starts being an agency.

## Contradict / confirm flow

Some findings are deliberate. Example:

> design-judge: "Hero on /papa uses gradient outside design.md tokens"

If this was intentional (memorial pages get a unique gradient), Frank confirms:

```
/sentinel confirm-exception <finding-id> "Memorial-page exception per design review 2026-05-05"
```

This writes a `confirmed-exception` SIS entry that suppresses future findings of the same shape.

The contradict flow works the inverse way:

```
/sentinel contradict <finding-id> "PSI hit anomaly — manual measurement shows INP=180ms"
```

This marks the finding as disputed; future scans will retry and look for confirmation.

## ReasoningBank patterns

Over time, SIS accumulates patterns Sentinel can learn from:

```
PATTERN: "INP regression on route X"
  Past instances:
    - 2026-03-15 /library/atomic-habits → fix: AVIF + priority
    - 2026-04-02 /workshops/ikigai-branding → fix: dynamic import wizard
    - 2026-05-07 /papa → unresolved
  Common cause: heavy client component in hero

SUGGESTED ACTION: profile bundle, identify hero component, dynamic-import or move to RSC
```

This is generated from SIS entries via the existing ReasoningBank skill. Sentinel just writes the entries; SIS does the pattern recognition.

## Without SIS

Sentinel still produces:
- Daily snapshots (data/snapshots/)
- Daily briefs (data/briefs/)
- Findings stream (data/findings/)
- Verdicts via judges

What you lose:
- Pattern recall in briefs
- Confirmed-exception suppression
- Cross-site correlation ("INP regressed on 3 sites this week")
- Historical context in findings ("first seen 90 days ago")

Sentinel is built so SIS is enrichment, not requirement.

## Roadmap

- [ ] SIS MCP write integration in CLI
- [ ] `confirm-exception` and `contradict` subcommands
- [ ] Pattern recall in daily brief
- [ ] Quarterly retro that mines SIS for cross-site patterns
- [ ] Auto-PR generation for findings with confirmed-fix patterns in SIS
