/**
 * Regression detection — compare today's snapshot to a baseline window
 * (default: 7 days back). Surfaces routes/metrics that worsened beyond a threshold.
 *
 * Strategy: for each metric per route, compute (today - baseline) / baseline.
 * If absolute value > threshold AND crosses budget, flag as regression.
 * Conversely, if value improved by > threshold, flag as a win.
 *
 * This is what makes a daily brief useful — without trend, every day looks the same.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { SNAPSHOTS_DIR, isoDate } from '../core/fs.mjs';

const REGRESSION_THRESHOLD = 0.10;  // 10% worse
const WIN_THRESHOLD = 0.15;          // 15% better (avoid celebrating noise)

function pct(today, baseline) {
  if (baseline == null || baseline === 0) return null;
  return (today - baseline) / baseline;
}

async function loadSnapshotsForSite(siteId, dimension, days = 7) {
  const out = {};
  try {
    const dates = (await fs.readdir(SNAPSHOTS_DIR)).sort().reverse();
    for (const date of dates.slice(0, days + 1)) {
      const file = path.join(SNAPSHOTS_DIR, date, siteId, `${dimension}.json`);
      try {
        const raw = await fs.readFile(file, 'utf8');
        out[date] = JSON.parse(raw);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  return out;
}

/**
 * Detect CWV regressions for a site.
 * Compares today (latest) vs the median of the last 7 days excluding today.
 */
export async function detectCwvRegressions({ siteId, slo, days = 7 }) {
  const all = await loadSnapshotsForSite(siteId, 'cwv', days + 1);
  const dates = Object.keys(all).sort().reverse();
  if (dates.length < 2) return { regressions: [], wins: [], noBaseline: true };

  const todayDate = dates[0];
  const today = all[todayDate];
  const baselineDates = dates.slice(1);

  // Build baseline: median of last N days per route×device×metric
  const baselineRoutes = new Map(); // key: route|device|metric → [values]
  for (const d of baselineDates) {
    for (const r of all[d].routes ?? []) {
      if (r.error) continue;
      const key = `${r.route}|${r.device}`;
      const cur = baselineRoutes.get(key) ?? { lcp: [], inp: [], cls: [], performance: [] };
      if (r.cwv?.lcp != null) cur.lcp.push(r.cwv.lcp);
      if (r.cwv?.inp != null) cur.inp.push(r.cwv.inp);
      if (r.cwv?.cls != null) cur.cls.push(r.cwv.cls);
      if (r.scores?.performance != null) cur.performance.push(r.scores.performance);
      baselineRoutes.set(key, cur);
    }
  }
  const median = (arr) => {
    if (arr.length === 0) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const regressions = [];
  const wins = [];

  for (const r of today.routes ?? []) {
    if (r.error) continue;
    const key = `${r.route}|${r.device}`;
    const baseline = baselineRoutes.get(key);
    if (!baseline) continue;

    const checks = [
      { metric: 'lcp', val: r.cwv?.lcp, base: median(baseline.lcp), budget: slo.lcp, lower: true },
      { metric: 'inp', val: r.cwv?.inp, base: median(baseline.inp), budget: slo.inp, lower: true },
      { metric: 'cls', val: r.cwv?.cls, base: median(baseline.cls), budget: slo.cls, lower: true },
      { metric: 'performance', val: r.scores?.performance, base: median(baseline.performance), budget: slo.performance, lower: false },
    ];

    for (const c of checks) {
      if (c.val == null || c.base == null) continue;
      const change = pct(c.val, c.base);
      if (change == null) continue;

      const worsened = c.lower ? change > REGRESSION_THRESHOLD : change < -REGRESSION_THRESHOLD;
      const improved = c.lower ? change < -WIN_THRESHOLD : change > WIN_THRESHOLD;
      const overBudget = c.lower ? c.val > c.budget : c.val < c.budget;

      if (worsened && overBudget) {
        regressions.push({
          route: r.route,
          device: r.device,
          metric: c.metric,
          today: c.val,
          baseline: c.base,
          changePct: Math.round(change * 100),
          budget: c.budget,
        });
      }
      if (improved) {
        wins.push({
          route: r.route,
          device: r.device,
          metric: c.metric,
          today: c.val,
          baseline: c.base,
          changePct: Math.round(change * 100),
        });
      }
    }
  }

  return { regressions, wins, todayDate, baselineDays: baselineDates.length };
}

/**
 * Compare crawl status across days — surfaces "this route went 200 → 404 today."
 */
export async function detectCrawlChanges({ siteId, days = 7 }) {
  const all = await loadSnapshotsForSite(siteId, 'crawl', days + 1);
  const dates = Object.keys(all).sort().reverse();
  if (dates.length < 2) return { broke: [], fixed: [], noBaseline: true };

  const today = all[dates[0]];
  const yesterday = all[dates[1]];

  const broke = [];
  const fixed = [];

  const todayRoutes = new Map((today.routes ?? []).map(r => [r.route, r]));
  const yesterdayRoutes = new Map((yesterday.routes ?? []).map(r => [r.route, r]));

  for (const [route, t] of todayRoutes.entries()) {
    const y = yesterdayRoutes.get(route);
    if (!y) continue;
    const tOk = t.status === 200;
    const yOk = y.status === 200;
    if (yOk && !tOk) broke.push({ route, fromStatus: y.status, toStatus: t.status ?? 'error' });
    if (!yOk && tOk) fixed.push({ route, fromStatus: y.status, toStatus: t.status });
  }

  return { broke, fixed, todayDate: dates[0], baselineDate: dates[1] };
}

/**
 * Build a sparkline-shaped trend indicator from up to 7 numeric points.
 * Uses unicode block characters that render well in terminal + Markdown.
 */
export function sparkline(values) {
  if (!values || values.length === 0) return '·';
  const blocks = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
  const valid = values.filter(v => v != null);
  if (valid.length === 0) return '·';
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const range = max - min || 1;
  return values
    .map(v => v == null ? ' ' : blocks[Math.min(blocks.length - 1, Math.floor(((v - min) / range) * (blocks.length - 1)))])
    .join('');
}

/**
 * 7-day trend per metric per site. Returns sparkline-ready arrays.
 */
export async function buildTrend({ siteId, days = 7 }) {
  const all = await loadSnapshotsForSite(siteId, 'cwv', days);
  const dates = Object.keys(all).sort();

  // Pick mobile / route for representative trend
  const lcp = [];
  const inp = [];
  const perf = [];
  for (const d of dates) {
    const home = all[d].routes?.find(r => r.route === '/' && r.device === 'mobile') ?? all[d].routes?.[0];
    lcp.push(home?.cwv?.lcp ?? null);
    inp.push(home?.cwv?.inp ?? null);
    perf.push(home?.scores?.performance ?? null);
  }

  return {
    days: dates,
    lcp,
    inp,
    perf,
    lcpSparkline: sparkline(lcp),
    inpSparkline: sparkline(inp),
    perfSparkline: sparkline(perf),
  };
}
