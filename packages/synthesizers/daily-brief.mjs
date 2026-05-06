/**
 * Daily brief synthesizer.
 * Reads latest snapshot for every site + every dimension, produces a single
 * Markdown brief grouped by severity. Persists to data/briefs/YYYY-MM-DD.md.
 *
 * The brief is the artefact Frank reads first thing — readable as text,
 * but also structured enough to email / Slack / pipe into a status page.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { loadSites } from '../core/sites.mjs';
import { readLatestSnapshot, writeBrief, isoDate, BRIEFS_DIR } from '../core/fs.mjs';

function statusEmoji(level) {
  return { green: '🟢', yellow: '🟡', red: '🔴', gray: '⚪' }[level] ?? '⚪';
}

function sloViolations(cwvSnapshot, slo) {
  if (!cwvSnapshot?.data?.routes) return [];
  const findings = [];
  for (const r of cwvSnapshot.data.routes) {
    if (r.error) continue;
    const checks = [
      { metric: 'lcp', val: r.cwv?.lcp, budget: slo.lcp, lower: true },
      { metric: 'inp', val: r.cwv?.inp, budget: slo.inp, lower: true },
      { metric: 'cls', val: r.cwv?.cls, budget: slo.cls, lower: true },
      { metric: 'performance', val: r.scores?.performance, budget: slo.performance, lower: false },
    ];
    for (const c of checks) {
      if (c.val == null) continue;
      const violated = c.lower ? c.val > c.budget : c.val < c.budget;
      if (violated) {
        findings.push({
          route: r.route,
          device: r.device,
          metric: c.metric,
          measured: c.val,
          budget: c.budget,
        });
      }
    }
  }
  return findings;
}

function severity(findings) {
  if (findings.length === 0) return 'green';
  if (findings.some(f => {
    if (f.metric === 'lcp' || f.metric === 'inp') return f.measured > f.budget * 1.5;
    if (f.metric === 'cls') return f.measured > f.budget * 2;
    if (f.metric === 'performance') return f.measured < f.budget - 15;
    return false;
  })) return 'red';
  return 'yellow';
}

async function gatherSiteSummary(site) {
  const dims = ['cwv', 'deploys', 'repo', 'crawl', 'schema', 'freshness'];
  const snapshots = {};
  for (const d of dims) {
    snapshots[d] = await readLatestSnapshot({ siteId: site.id, dimension: d });
  }

  const perfFindings = sloViolations(snapshots.cwv, site.slo);
  const perfLevel = severity(perfFindings);

  const deployState = snapshots.deploys?.data?.latestProduction?.state ?? null;
  const deployLevel = deployState === 'READY' ? 'green'
    : deployState === 'ERROR' ? 'red'
    : deployState ? 'yellow' : 'gray';

  const crawlRoutes = snapshots.crawl?.data?.routes ?? [];
  const crawlOk = crawlRoutes.filter(r => r.status === 200).length;
  const crawlLevel = crawlRoutes.length === 0 ? 'gray'
    : crawlOk === crawlRoutes.length ? 'green'
    : crawlOk / crawlRoutes.length < 0.5 ? 'red' : 'yellow';

  const schemaRoutes = snapshots.schema?.data?.routes ?? [];
  const schemaInvalid = schemaRoutes.filter(r => !r.allValid).length;
  const schemaLevel = schemaRoutes.length === 0 ? 'gray'
    : schemaInvalid === 0 ? 'green'
    : schemaInvalid > schemaRoutes.length / 2 ? 'red' : 'yellow';

  const freshRoutes = snapshots.freshness?.data?.routes ?? [];
  const stale = freshRoutes.filter(r => r.verdict === 'yellow' || r.verdict === 'red').length;
  const freshLevel = snapshots.freshness?.data?.skipped ? 'gray'
    : stale === 0 ? 'green'
    : freshRoutes.some(r => r.verdict === 'red') ? 'red' : 'yellow';

  // Aggregate site verdict
  const levels = [perfLevel, deployLevel, crawlLevel, schemaLevel, freshLevel];
  const overall = levels.includes('red') ? 'red'
    : levels.includes('yellow') ? 'yellow'
    : levels.every(l => l === 'gray') ? 'gray'
    : 'green';

  return {
    site,
    overall,
    perf: { level: perfLevel, findings: perfFindings },
    deploy: { level: deployLevel, state: deployState, latest: snapshots.deploys?.data?.latestProduction },
    crawl: { level: crawlLevel, ok: crawlOk, total: crawlRoutes.length, routes: crawlRoutes },
    schema: { level: schemaLevel, invalid: schemaInvalid, total: schemaRoutes.length, routes: schemaRoutes },
    fresh: { level: freshLevel, stale, total: freshRoutes.length, routes: freshRoutes },
    snapshots,
  };
}

function renderRoute(route, summary) {
  const route1 = route.route ?? route;
  return `\`${route1}\``;
}

function renderSiteSection(s) {
  const lines = [];
  const head = `### ${statusEmoji(s.overall)} ${s.site.name} · \`${s.site.host}\``;
  lines.push(head);
  lines.push('');

  if (s.deploy.state) {
    const dur = s.deploy.latest?.durationMs ? `${(s.deploy.latest.durationMs / 1000).toFixed(0)}s` : '—';
    const sha = s.deploy.latest?.sha?.slice(0, 7) ?? '—';
    lines.push(`- **Deploy** ${statusEmoji(s.deploy.level)} ${s.deploy.state} · build ${dur} · \`${sha}\``);
  }

  if (s.perf.findings.length === 0 && s.snapshots.cwv) {
    lines.push(`- **Performance** ${statusEmoji('green')} all routes within SLO`);
  } else if (s.perf.findings.length > 0) {
    lines.push(`- **Performance** ${statusEmoji(s.perf.level)} ${s.perf.findings.length} SLO violations:`);
    for (const f of s.perf.findings.slice(0, 5)) {
      lines.push(`  - \`${f.route}\` (${f.device}) · ${f.metric.toUpperCase()} ${Math.round(f.measured)} vs budget ${f.budget}`);
    }
    if (s.perf.findings.length > 5) lines.push(`  - …and ${s.perf.findings.length - 5} more`);
  }

  if (s.crawl.total > 0) {
    if (s.crawl.level === 'green') {
      lines.push(`- **Crawl** ${statusEmoji('green')} ${s.crawl.ok}/${s.crawl.total} routes return 200`);
    } else {
      lines.push(`- **Crawl** ${statusEmoji(s.crawl.level)} ${s.crawl.ok}/${s.crawl.total} routes 200 — broken:`);
      for (const r of s.crawl.routes.filter(r => r.status !== 200).slice(0, 5)) {
        lines.push(`  - \`${r.route}\` → ${r.status ?? r.error?.slice(0, 60) ?? 'unknown'}`);
      }
    }
  }

  if (s.schema.total > 0 && s.schema.level !== 'green') {
    lines.push(`- **Schema** ${statusEmoji(s.schema.level)} ${s.schema.invalid}/${s.schema.total} routes have invalid JSON-LD`);
  }

  if (s.fresh.total > 0 && s.fresh.level !== 'green' && s.fresh.level !== 'gray') {
    lines.push(`- **Freshness** ${statusEmoji(s.fresh.level)} ${s.fresh.stale} stale routes:`);
    for (const r of s.fresh.routes.filter(r => r.verdict === 'red' || r.verdict === 'yellow').slice(0, 5)) {
      lines.push(`  - \`${r.route}\` · ${r.ageDays}d old · rule \`${r.rule?.pattern}\` (max ${r.rule?.maxAgeDays}d)`);
    }
  }

  if (s.overall === 'green') {
    lines.push(`- ${statusEmoji('green')} all dimensions within budget`);
  }

  lines.push('');
  return lines.join('\n');
}

export async function synthesizeBrief({ date = isoDate() } = {}) {
  const sites = await loadSites();
  const summaries = [];
  for (const site of sites) {
    summaries.push(await gatherSiteSummary(site));
  }

  // Sort: red > yellow > green > gray
  const order = { red: 0, yellow: 1, green: 2, gray: 3 };
  summaries.sort((a, b) => order[a.overall] - order[b.overall]);

  const totals = {
    red: summaries.filter(s => s.overall === 'red').length,
    yellow: summaries.filter(s => s.overall === 'yellow').length,
    green: summaries.filter(s => s.overall === 'green').length,
    gray: summaries.filter(s => s.overall === 'gray').length,
  };

  const lines = [];
  lines.push(`# Sentinel daily brief — ${date}`);
  lines.push('');
  lines.push(`**Portfolio:** ${summaries.length} sites monitored`);
  lines.push(`- 🔴 ${totals.red} red · 🟡 ${totals.yellow} yellow · 🟢 ${totals.green} green · ⚪ ${totals.gray} not yet scanned`);
  lines.push('');

  // Top actions: synthesize the 3 highest-impact items across the portfolio
  const actions = [];
  for (const s of summaries) {
    if (s.overall !== 'red' && s.overall !== 'yellow') continue;
    if (s.deploy.level === 'red') {
      actions.push(`Fix failed production deploy on **${s.site.name}** (${s.site.host})`);
    }
    for (const f of s.perf.findings.slice(0, 2)) {
      actions.push(`**${s.site.name}** — improve ${f.metric.toUpperCase()} on \`${f.route}\` (${Math.round(f.measured)} vs ${f.budget})`);
    }
    for (const r of s.crawl.routes.filter(r => r.status >= 400 && r.status < 600).slice(0, 2)) {
      actions.push(`**${s.site.name}** — \`${r.route}\` returns ${r.status}`);
    }
  }
  if (actions.length > 0) {
    lines.push('## Top actions');
    lines.push('');
    for (const a of actions.slice(0, 5)) lines.push(`1. ${a}`);
    lines.push('');
  }

  lines.push('## Sites');
  lines.push('');
  for (const s of summaries) {
    lines.push(renderSiteSection(s));
  }

  lines.push('---');
  lines.push('');
  lines.push(`_Generated ${new Date().toISOString()} by [Sentinel](https://github.com/frankxai/sentinel)._`);

  const markdown = lines.join('\n');
  const filePath = await writeBrief({ date, markdown });
  return { path: filePath, markdown, totals, summaries };
}
