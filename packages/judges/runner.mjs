/**
 * Autonomous judge runner.
 *
 * Pipeline:
 *   1. Load the judge prompt (from packages/judges/<id>-judge.md)
 *   2. Gather snapshot inputs the judge declares it needs
 *   3. Optionally load brand standards (design.md, taste.md, voice file)
 *   4. Build a cached system + user message
 *   5. Call Claude — extract JSON verdict
 *   6. Persist finding to data/findings/<site>.jsonl
 *   7. Persist cost telemetry to data/costs/<date>.jsonl
 *   8. Optional: write to SIS Memory Palace if SIS_ROOT is set
 *
 * Returns the parsed verdict + cost so the CLI can render results.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JUDGES, loadJudgePrompt } from './index.mjs';
import { callClaude, buildCachedSystem, DEFAULT_MODEL } from './anthropic-client.mjs';
import { readLatestSnapshot, appendFinding, REPO_ROOT, isoDate, isoStamp } from '../core/fs.mjs';
import { capabilities } from '../core/env.mjs';
import { writeFinding as writeSisFinding } from '../core/sis.mjs';

const COSTS_DIR = path.join(REPO_ROOT, 'data', 'costs');

async function ensureDir(p) {
  await fs.mkdir(p, { recursive: true });
}

async function recordCost(record) {
  await ensureDir(COSTS_DIR);
  const file = path.join(COSTS_DIR, `${isoDate()}.jsonl`);
  const line = JSON.stringify({ at: isoStamp(), ...record }) + '\n';
  await fs.appendFile(file, line, 'utf8');
}

/**
 * Load brand standard files for a site, if present and accessible.
 * Returns concatenated text or null.
 */
async function loadBrandStandards(site, judgeId) {
  if (!site.brandStandards || !site.localPath) return null;
  const filesByJudge = {
    design: ['design', 'taste'],
    copy:   ['voice'],
    seo:    [],
    perf:   [],
    a11y:   [],
    schema: [],
    'ai-citation': [],
    freshness: [],
  };
  const wanted = filesByJudge[judgeId] ?? [];
  if (wanted.length === 0) return null;

  const blocks = [];
  for (const w of wanted) {
    const rel = site.brandStandards[w];
    if (!rel) continue;
    const full = path.join(site.localPath, rel);
    try {
      const raw = await fs.readFile(full, 'utf8');
      blocks.push(`## ${w} standard (from ${rel})\n\n${raw}`);
    } catch (e) {
      // Standard file missing — that's a finding too, but not blocking
    }
  }
  return blocks.length > 0 ? blocks.join('\n\n') : null;
}

/**
 * Try to extract a JSON object from the model's response text.
 * Models often wrap JSON in ```json fences, prefix with prose, or both.
 */
export function extractJson(text) {
  if (!text) return null;
  // Try fenced first
  const fenced = text.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  if (fenced) {
    try { return JSON.parse(fenced[1]); } catch { /* fall through */ }
  }
  // Find first { ... last } chunk
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try { return JSON.parse(text.slice(first, last + 1)); } catch { /* fall through */ }
  }
  return null;
}

/**
 * Run one judge for one site. Returns { verdict, cost, elapsedMs, raw }.
 *
 * @param {Object} opts
 * @param {Object} opts.site - SiteConfig
 * @param {string} opts.judgeId
 * @param {string} [opts.model]
 * @param {boolean} [opts.persist] - Write finding to JSONL (default true)
 */
export async function runJudge({ site, judgeId, model = DEFAULT_MODEL, persist = true }) {
  const caps = capabilities();
  if (!caps.anthropic) {
    return { skipped: true, reason: 'ANTHROPIC_API_KEY not set' };
  }

  const judge = JUDGES.find(j => j.id === judgeId);
  if (!judge) throw new Error(`Unknown judge: ${judgeId}`);

  // 1. Prompt
  const judgePrompt = await loadJudgePrompt(judgeId);

  // 2. Snapshots
  const inputs = { site };
  const missing = [];
  for (const dim of judge.needs) {
    const snap = await readLatestSnapshot({ siteId: site.id, dimension: dim });
    if (snap) inputs[dim] = snap.data;
    else missing.push(dim);
  }
  if (missing.length === judge.needs.length) {
    return { skipped: true, reason: `No snapshots for ${missing.join(', ')} — run sentinel scan first` };
  }

  // 3. Brand standards (cached)
  const standards = await loadBrandStandards(site, judgeId);

  // 4. Build messages
  const systemBlocks = [
    judgePrompt,
    standards ? `# Brand standards for ${site.name}\n\n${standards}` : null,
  ];
  const system = buildCachedSystem(systemBlocks);

  const userPayload = JSON.stringify(inputs, null, 2);
  const messages = [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text:
            `# Inputs\n\n` +
            (missing.length > 0 ? `(Missing dimensions: ${missing.join(', ')} — proceed without)\n\n` : '') +
            '```json\n' + userPayload + '\n```\n\n' +
            `# Task\n\nReturn ONLY a single JSON object matching the verdict schema in your prompt. No prose, no preamble, no markdown fences. Begin your response with \`{\` and end with \`}\`.`,
        },
      ],
    },
  ];

  // 5. Call Claude
  const result = await callClaude({ model, system, messages, maxTokens: 4096 });

  // 6. Parse
  const verdict = extractJson(result.text);
  if (!verdict) {
    return {
      skipped: false,
      error: 'Could not parse JSON from model response',
      raw: result.text.slice(0, 500),
      cost: result.cost,
      elapsedMs: result.elapsedMs,
    };
  }

  // 7. Persist finding (local + SIS if available)
  if (persist) {
    await appendFinding({
      siteId: site.id,
      finding: {
        judge: judgeId,
        model: result.model,
        verdict,
        cost: result.cost.totalUsd,
        elapsedMs: result.elapsedMs,
      },
    });
    await recordCost({
      site: site.id,
      judge: judgeId,
      model: result.model,
      ...result.cost,
      elapsedMs: result.elapsedMs,
      cacheHit: (result.usage?.cache_read_input_tokens ?? 0) > 0,
    });
    // SIS write — graceful no-op when SIS_ROOT not set
    try {
      await writeSisFinding({
        site: site.id,
        judge: judgeId,
        verdict,
        snapshotRef: `data/snapshots/${isoDate()}/${site.id}/`,
      });
    } catch { /* SIS optional */ }
  }

  return { verdict, cost: result.cost, elapsedMs: result.elapsedMs, model: result.model, raw: result.text };
}

/**
 * Run all (or specified) judges for a site, in sequence.
 * Returns summary suitable for CLI display.
 */
export async function runAllJudges({ site, judgeIds, model }) {
  const ids = judgeIds ?? JUDGES.map(j => j.id);
  const results = {};
  let totalCost = 0;
  for (const id of ids) {
    try {
      const r = await runJudge({ site, judgeId: id, model });
      results[id] = r;
      if (r.cost) totalCost += r.cost.totalUsd;
    } catch (err) {
      results[id] = { error: err.message };
    }
  }
  return { site: site.id, results, totalCostUsd: totalCost };
}
