/**
 * Daily brief synthesizer.
 * Reads latest snapshots + 7d trend + regressions, produces structured Markdown.
 *
 * Sections:
 *   1. Header (date, portfolio counts)
 *   2. Top actions (synthesized across sites, ranked by impact)
 *   3. Regressions (changes worse than baseline)
 *   4. Wins (improvements vs baseline)
 *   5. Per-site detail
 *   6. Cost telemetry (if judges ran)
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { loadSites } from '../core/sites.mjs';
import {
  readLatestSnapshot, writeBrief, isoDate, REPO_ROOT,
} from '../core/fs.mjs';
import { detectCwvRegressions, detectCrawlChanges, buildTrend } from './regression.mjs';

const COSTS_DIR = path.join(REPO_ROOT, 'data', 'costs');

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
          severity: c.lower
            ? c.val > c.budget * 1.5 ? 'red' : 'yellow'
            : c.val < c.budget - 15 ? 'red' : 'yellow',
        });
      }
    }
  }
  return findings;
}

function aggregateSeverity(findings) {
  if (findings.length === 0) return 'green';
  if (findings.some(f => f.severity === 'red')) return 'red';
  return 'yellow';
}

async function gatherSiteSummary(site) {
  const dims = ['cwv', 'deploys', 'repo', 'crawl', 'schema', 'freshness',
                'sitemap', 'robots', 'tls', 'dns', 'og', 'links'];
  const snapshots = {};
  for (const d of dims) {
    snapshots[d] = await readLatestSnapshot({ siteId: site.id, dimension: d });
  }

  const perfFindings = sloViolations(snapshots.cwv, site.slo);
  const perfLevel = aggregateSeverity(perfFindings);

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

  const tlsVerdict = snapshots.tls?.data?.verdict ?? 'gray';
  const dnsVerdict = snapshots.dns?.data?.verdict ?? 'gray';

  // Trends + regressions
  const [regressions, crawlChanges, trend] = await Promise.all([
    detectCwvRegressions({ siteId: site.id, slo: site.slo }),
    detectCrawlChanges({ siteId: site.id }),
    buildTrend({ siteId: site.id }),
  ]);

  const levels = [perfLevel, deployLevel, crawlLevel, schemaLevel, freshLevel, tlsVerdict, dnsVerdict];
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
    tls: snapshots.tls?.data ?? null,
    dns: snapshots.dns?.data ?? null,
    sitemap: snapshots.sitemap?.data ?? null,
    robots: snapshots.robots?.data ?? null,
    og: snapshots.og?.data ?? null,
    links: snapshots.links?.data ?? null,
    regressions,
    crawlChanges,
    trend,
    snapshots,
  };
}

async function readTodaysCosts() {
  const file = path.join(COSTS_DIR, `${isoDate()}.jsonl`);
  try {
    const raw = await fs.readFile(file, 'utf8');
    const lines = raw.trim().split('\n').filter(Boolean);
    const records = lines.map(l => JSON.parse(l));
    const totalUsd = records.reduce((s, r) => s + (r.totalUsd ?? 0), 0);
    const cacheHits = records.filter(r => r.cacheHit).length;
    return { records, totalUsd, cacheHits };
  } catch (e) {
    return null;
  }
}

function renderSiteSection(s) {
  const lines = [];
  lines.push(`### ${statusEmoji(s.overall)} ${s.site.name} · \`${s.site.host}\``);
  lines.push('');

  // Trend line
  if (s.trend && s.trend.lcpSparkline.replace(/[ ·]/g, '').length > 0) {
    lines.push(`> **7d trend** — LCP \`${s.trend.lcpSparkline}\` · INP \`${s.trend.inpSparkline}\` · Perf \`${s.trend.perfSparkline}\``);
    lines.push('');
  }

  // Deploy
  if (s.deploy.state) {
    const dur = s.deploy.latest?.durationMs ? `${(s.deploy.latest.durationMs / 1000).toFixed(0)}s` : '—';
    const sha = s.deploy.latest?.sha?.slice(0, 7) ?? '—';
    lines.push(`- **Deploy** ${statusEmoji(s.deploy.level)} ${s.deploy.state} · build ${dur} · \`${sha}\``);
  }

  // Performance findings
  if (s.perf.findings.length > 0) {
    lines.push(`- **Performance** ${statusEmoji(s.perf.level)} ${s.perf.findings.length} SLO violations:`);
    for (const f of s.perf.findings.slice(0, 5)) {
      lines.push(`  - \`${f.route}\` (${f.device}) · ${f.metric.toUpperCase()} ${Math.round(f.measured)} vs budget ${f.budget}`);
    }
    if (s.perf.findings.length > 5) lines.push(`  - …and ${s.perf.findings.length - 5} more`);
  } else if (s.snapshots.cwv) {
    lines.push(`- **Performance** ${statusEmoji('green')} all routes within SLO`);
  }

  // Crawl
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

  // Schema
  if (s.schema.total > 0 && s.schema.level !== 'green') {
    lines.push(`- **Schema** ${statusEmoji(s.schema.level)} ${s.schema.invalid}/${s.schema.total} routes have invalid JSON-LD`);
  }

  // Sitemap
  if (s.sitemap && !s.sitemap.missing && s.sitemap.missingFromSitemap?.length > 0) {
    lines.push(`- **Sitemap** ${statusEmoji('yellow')} ${s.sitemap.missingFromSitemap.length} critical routes not in sitemap.xml:`);
    for (const r of s.sitemap.missingFromSitemap.slice(0, 5)) lines.push(`  - \`${r}\``);
  } else if (s.sitemap?.missing) {
    lines.push(`- **Sitemap** ${statusEmoji('red')} no sitemap.xml found`);
  }

  // Robots / AI bots
  if (s.robots && !s.robots.missing && s.robots.summary) {
    const r = s.robots.summary;
    if (r.blocked > 0 || r.partial > 0) {
      lines.push(`- **Robots** ${statusEmoji('yellow')} ${r.blocked} AI bots blocked, ${r.partial} partial — verify intent`);
    }
  } else if (s.robots?.missing) {
    lines.push(`- **Robots** ${statusEmoji('yellow')} no robots.txt at /robots.txt`);
  }

  // TLS
  if (s.tls && !s.tls.error) {
    if (s.tls.daysUntilExpiry < 30) {
      lines.push(`- **TLS** ${statusEmoji(s.tls.verdict)} cert expires in ${s.tls.daysUntilExpiry}d`);
    }
  } else if (s.tls?.error) {
    lines.push(`- **TLS** ${statusEmoji('red')} ${s.tls.error}`);
  }

  // DNS
  if (s.dns?.notes && s.dns.notes.length > 0) {
    for (const note of s.dns.notes) {
      lines.push(`- **DNS** ${statusEmoji('green')} ${note}`);
    }
  }

  // OG
  if (s.og && s.og.duplicateGroups?.length > 0) {
    lines.push(`- **Open Graph** ${statusEmoji('yellow')} ${s.og.duplicateGroups.length} OG-image duplicates across routes`);
  }

  // Internal links
  if (s.links && s.links.orphans?.length > 0) {
    lines.push(`- **Internal links** ${statusEmoji('yellow')} ${s.links.orphans.length} orphan routes (no inbound links from configured set)`);
    for (const r of s.links.orphans.slice(0, 3)) lines.push(`  - \`${r}\``);
  }

  // Freshness
  if (s.fresh.total > 0 && s.fresh.level !== 'green' && s.fresh.level !== 'gray') {
    lines.push(`- **Freshness** ${statusEmoji(s.fresh.level)} ${s.fresh.stale} stale routes:`);
    for (const r of s.fresh.routes.filter(r => r.verdict === 'red' || r.verdict === 'yellow').slice(0, 3)) {
      lines.push(`  - \`${r.route}\` · ${r.ageDays}d old · rule \`${r.rule?.pattern}\` (max ${r.rule?.maxAgeDays}d)`);
    }
  }

  // Regressions
  if (s.regressions?.regressions?.length > 0) {
    lines.push(`- **Regressions** ${statusEmoji('red')} ${s.regressions.regressions.length} metrics worsened vs ${s.regressions.baselineDays}d baseline:`);
    for (const r of s.regressions.regressions.slice(0, 3)) {
      lines.push(`  - \`${r.route}\` (${r.device}) · ${r.metric.toUpperCase()} ${Math.round(r.today)} vs ${Math.round(r.baseline)} (${r.changePct > 0 ? '+' : ''}${r.changePct}%)`);
    }
  }

  // Wins
  if (s.regressions?.wins?.length > 0) {
    lines.push(`- **Wins** ${statusEmoji('green')} ${s.regressions.wins.length} metrics improved:`);
    for (const w of s.regressions.wins.slice(0, 2)) {
      lines.push(`  - \`${w.route}\` (${w.device}) · ${w.metric.toUpperCase()} ${Math.round(w.today)} (was ${Math.round(w.baseline)}, ${w.changePct > 0 ? '+' : ''}${w.changePct}%)`);
    }
  }

  // Newly broken
  if (s.crawlChanges?.broke?.length > 0) {
    lines.push(`- **Newly broken since ${s.crawlChanges.baselineDate}** ${statusEmoji('red')}:`);
    for (const r of s.crawlChanges.broke.slice(0, 3)) {
      lines.push(`  - \`${r.route}\` ${r.fromStatus} → ${r.toStatus}`);
    }
  }

  if (s.crawlChanges?.fixed?.length > 0) {
    lines.push(`- **Newly fixed** ${statusEmoji('green')} ${s.crawlChanges.fixed.length} routes recovered`);
  }

  if (s.overall === 'green' && lines.length === 2) {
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

  const order = { red: 0, yellow: 1, green: 2, gray: 3 };
  summaries.sort((a, b) => order[a.overall] - order[b.overall]);

  const totals = {
    red: summaries.filter(s => s.overall === 'red').length,
    yellow: summaries.filter(s => s.overall === 'yellow').length,
    green: summaries.filter(s => s.overall === 'green').length,
    gray: summaries.filter(s => s.overall === 'gray').length,
  };

  const allRegressions = summaries.flatMap(s => s.regressions?.regressions ?? []);
  const allWins = summaries.flatMap(s => s.regressions?.wins ?? []);
  const allNewBroken = summaries.flatMap(s =>
    (s.crawlChanges?.broke ?? []).map(b => ({ ...b, site: s.site.name }))
  );

  // Costs
  const costs = await readTodaysCosts();

  const lines = [];
  lines.push(`# Sentinel daily brief — ${date}`);
  lines.push('');
  lines.push(`**Portfolio:** ${summaries.length} sites monitored`);
  lines.push(`- 🔴 ${totals.red} red · 🟡 ${totals.yellow} yellow · 🟢 ${totals.green} green${totals.gray > 0 ? ` · ⚪ ${totals.gray} not yet scanned` : ''}`);

  if (allRegressions.length > 0 || allNewBroken.length > 0) {
    lines.push('');
    lines.push(`**Trend:** ${allRegressions.length} performance regressions · ${allNewBroken.length} routes newly broken · ${allWins.length} wins vs baseline`);
  }

  if (costs && costs.totalUsd > 0) {
    lines.push('');
    lines.push(`**Judging:** ${costs.records.length} runs · $${costs.totalUsd.toFixed(4)} · ${costs.cacheHits}/${costs.records.length} cache-hit`);
  }
  lines.push('');

  // Top actions: synthesize across sites + dimensions
  const actions = [];
  for (const s of summaries) {
    if (s.deploy.level === 'red') {
      actions.push({ score: 100, text: `Fix failed production deploy on **${s.site.name}** (${s.site.host})` });
    }
    for (const f of s.perf.findings.filter(x => x.severity === 'red').slice(0, 2)) {
      actions.push({ score: 80, text: `**${s.site.name}** — improve ${f.metric.toUpperCase()} on \`${f.route}\` (${Math.round(f.measured)} vs ${f.budget})` });
    }
    for (const r of s.crawl.routes.filter(r => r.status >= 400 && r.status < 600).slice(0, 3)) {
      actions.push({ score: 70, text: `**${s.site.name}** — \`${r.route}\` returns ${r.status}` });
    }
    if (s.tls?.daysUntilExpiry != null && s.tls.daysUntilExpiry < 14) {
      actions.push({ score: 95, text: `**${s.site.name}** — TLS cert expires in ${s.tls.daysUntilExpiry}d (renew now)` });
    }
    for (const r of s.regressions?.regressions?.filter(r => Math.abs(r.changePct) > 25).slice(0, 2) ?? []) {
      actions.push({ score: 60, text: `**${s.site.name}** — ${r.metric.toUpperCase()} regressed ${r.changePct}% on \`${r.route}\`` });
    }
  }
  actions.sort((a, b) => b.score - a.score);

  if (actions.length > 0) {
    lines.push('## Top actions');
    lines.push('');
    for (const a of actions.slice(0, 6)) lines.push(`1. ${a.text}`);
    lines.push('');
  }

  if (allRegressions.length > 0) {
    lines.push('## Regressions (today vs 7d baseline)');
    lines.push('');
    for (const r of allRegressions.slice(0, 8)) {
      const site = summaries.find(s =>
        s.regressions?.regressions?.some(x => x === r))?.site.name ?? '';
      lines.push(`- **${site}** · ${r.metric.toUpperCase()} on \`${r.route}\` (${r.device}): ${Math.round(r.today)} vs ${Math.round(r.baseline)} (${r.changePct > 0 ? '+' : ''}${r.changePct}%)`);
    }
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
  return { path: filePath, markdown, totals, summaries, allRegressions, allWins };
}
