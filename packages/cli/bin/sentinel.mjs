#!/usr/bin/env node
/**
 * Sentinel CLI — primary surface.
 *
 * Subcommands:
 *   scan [--site X | --all] [--sensors a,b,c]   Run sensors, write snapshots
 *   status                                       Portfolio overview from latest snapshots
 *   audit --site X [--judge Y]                  Run judges against latest snapshot
 *   brief [--date YYYY-MM-DD]                    Synthesize daily Markdown brief
 *   sites                                        List configured sites
 *   doctor                                       Check capabilities + env health
 *   help                                         Show usage
 *
 * Examples:
 *   sentinel doctor
 *   sentinel scan --site frankx-ai
 *   sentinel scan --all
 *   sentinel status
 *   sentinel brief
 */

import { loadEnv, capabilities } from '../../core/env.mjs';
import { loadSites, getSite } from '../../core/sites.mjs';
import {
  writeSnapshot, readLatestSnapshot, isoDate, REPO_ROOT,
} from '../../core/fs.mjs';
import { log, statusBadge, colors } from '../../core/log.mjs';
import { SENSORS } from '../../sensors/index.mjs';
import * as sensors from '../../sensors/index.mjs';
import { synthesizeBrief } from '../../synthesizers/daily-brief.mjs';

await loadEnv();

const args = process.argv.slice(2);
const cmd = args[0] || 'help';
const flags = parseFlags(args.slice(1));

function parseFlags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { out[key] = next; i++; }
      else out[key] = true;
    }
  }
  return out;
}

async function cmdHelp() {
  console.log(`
${colors.bold('Sentinel')} — a standing AI agency for creator portfolios.

${colors.bold('Usage:')}
  ${colors.cyan('sentinel')} ${colors.dim('<command>')} ${colors.dim('[options]')}

${colors.bold('Commands:')}
  ${colors.cyan('scan')}      Run sensors and write JSON snapshots
              ${colors.dim('--site <id>      one site only')}
              ${colors.dim('--all            all configured sites')}
              ${colors.dim('--sensors a,b    only specific sensors')}
  ${colors.cyan('status')}    Portfolio overview from latest snapshots
  ${colors.cyan('audit')}     Run judges against latest snapshot
              ${colors.dim('--site <id>      required')}
              ${colors.dim('--judge <id>     specific judge (default: all)')}
              ${colors.dim('--autonomous     call Claude API directly (needs ANTHROPIC_API_KEY)')}
              ${colors.dim('--model <id>     model override (default: claude-sonnet-4-6)')}
  ${colors.cyan('brief')}     Synthesize daily Markdown brief
              ${colors.dim('--date YYYY-MM-DD')}
  ${colors.cyan('sites')}     List configured sites
  ${colors.cyan('doctor')}    Check capabilities + env health
  ${colors.cyan('help')}      Show this help

${colors.bold('Examples:')}
  ${colors.dim('$')} sentinel doctor
  ${colors.dim('$')} sentinel scan --site frankx-ai
  ${colors.dim('$')} sentinel scan --all --sensors psi,crawler
  ${colors.dim('$')} sentinel status
  ${colors.dim('$')} sentinel brief
`);
}

async function cmdSites() {
  const sites = await loadSites();
  log.header(`${sites.length} sites configured`);
  for (const s of sites) {
    const tags = (s.tags ?? []).map(t => colors.dim(`[${t}]`)).join(' ');
    console.log(`  ${colors.cyan(s.id.padEnd(28))} ${s.name.padEnd(24)} ${colors.dim(s.host)} ${tags}`);
  }
}

async function cmdDoctor() {
  log.header('Sentinel doctor');
  const caps = capabilities();
  const rows = [
    ['Vercel API',       caps.vercel,    'VERCEL_TOKEN — deploy status, build duration'],
    ['PageSpeed (free)', caps.psi,       '25k/day quota'],
    ['PageSpeed (key)',  caps.psiKeyed,  'PSI_API_KEY — raises quota'],
    ['GitHub API',       caps.github,    'GITHUB_TOKEN — PRs, CI, commits'],
    ['Search Console',   caps.gsc,       'GSC_REFRESH_TOKEN — query data'],
    ['Anthropic',        caps.anthropic, 'ANTHROPIC_API_KEY — judges'],
    ['SIS Memory',       caps.sis,       'SIS_ROOT — durable findings'],
    ['Slack alerts',     caps.slack,     'SLACK_ALERT_WEBHOOK'],
    ['Email brief',      caps.email,     'RESEND_API_KEY'],
  ];
  for (const [name, ok, note] of rows) {
    const dot = ok ? colors.green('●') : colors.gray('○');
    console.log(`  ${dot} ${name.padEnd(20)} ${colors.dim(note)}`);
  }

  const sites = await loadSites();
  console.log('');
  log.info(`${sites.length} sites configured. Repo at: ${colors.dim(REPO_ROOT)}`);

  console.log('');
  if (!caps.vercel)    log.warn('Without VERCEL_TOKEN, deploy telemetry is skipped (PSI still works).');
  if (!caps.github)    log.warn('Without GITHUB_TOKEN, public-repo data only (rate-limited).');
  if (!caps.anthropic) log.warn('Without ANTHROPIC_API_KEY, sensors run but judges are deferred.');
  if (caps.psi)        log.ok('Free PSI is enough to scan all 6 sites today.');
}

async function runSensorsForSite(site, sensorIds) {
  const date = isoDate();
  log.step(`Scanning ${colors.cyan(site.id)} ${colors.dim(`(${site.host})`)}`);

  const tasks = [];
  if (sensorIds.includes('psi')) {
    tasks.push((async () => {
      log.info(`  psi …`);
      const data = await sensors.collectPSI({ host: site.host, routes: site.criticalRoutes });
      await writeSnapshot({ siteId: site.id, dimension: 'cwv', data, date });
      log.ok(`  psi → ${data.skipped ? 'skipped' : `${data.routes?.length ?? 0} route×device measurements`}`);
    })());
  }
  if (sensorIds.includes('vercel')) {
    tasks.push((async () => {
      log.info(`  vercel …`);
      const data = await sensors.collectVercel({ projectSlug: site.vercelProject });
      await writeSnapshot({ siteId: site.id, dimension: 'deploys', data, date });
      log.ok(`  vercel → ${data.skipped ? `skipped (${data.reason})` : `${data.last7?.length ?? 0} recent deploys`}`);
    })());
  }
  if (sensorIds.includes('github')) {
    tasks.push((async () => {
      log.info(`  github …`);
      const data = await sensors.collectGitHub({ repo: site.githubRepo, branch: site.productionBranch });
      await writeSnapshot({ siteId: site.id, dimension: 'repo', data, date });
      log.ok(`  github → last commit ${data.defaultBranch?.committedAt?.slice(0, 10) ?? 'unknown'}`);
    })());
  }
  if (sensorIds.includes('crawler')) {
    tasks.push((async () => {
      log.info(`  crawler …`);
      const data = await sensors.collectCrawl({ host: site.host, routes: site.criticalRoutes });
      await writeSnapshot({ siteId: site.id, dimension: 'crawl', data, date });
      const ok = data.routes?.filter(r => r.status === 200).length ?? 0;
      log.ok(`  crawler → ${ok}/${data.routes?.length ?? 0} routes 200`);
    })());
  }
  if (sensorIds.includes('schema')) {
    tasks.push((async () => {
      log.info(`  schema …`);
      const data = await sensors.collectSchema({ host: site.host, routes: site.criticalRoutes });
      await writeSnapshot({ siteId: site.id, dimension: 'schema', data, date });
      const valid = data.routes?.filter(r => r.allValid).length ?? 0;
      log.ok(`  schema → ${valid}/${data.routes?.length ?? 0} routes valid`);
    })());
  }
  if (sensorIds.includes('freshness')) {
    tasks.push((async () => {
      log.info(`  freshness …`);
      const data = await sensors.collectFreshness({
        siteId: site.id,
        localPath: site.localPath,
        routes: site.criticalRoutes,
        freshnessRules: site.freshnessRules,
      });
      await writeSnapshot({ siteId: site.id, dimension: 'freshness', data, date });
      if (data.skipped) log.dim(`  freshness → skipped (${data.reason})`);
      else {
        const stale = data.routes?.filter(r => r.verdict !== 'green' && r.verdict !== 'unknown').length ?? 0;
        log.ok(`  freshness → ${stale} stale routes`);
      }
    })());
  }
  if (sensorIds.includes('sitemap')) {
    tasks.push((async () => {
      log.info(`  sitemap …`);
      const data = await sensors.collectSitemap({ host: site.host, criticalRoutes: site.criticalRoutes });
      await writeSnapshot({ siteId: site.id, dimension: 'sitemap', data, date });
      if (data.missing) log.warn(`  sitemap → missing (${data.reason})`);
      else log.ok(`  sitemap → ${data.urlCount ?? 0} URLs · ${data.missingFromSitemap?.length ?? 0} critical routes missing`);
    })());
  }
  if (sensorIds.includes('robots')) {
    tasks.push((async () => {
      log.info(`  robots …`);
      const data = await sensors.collectRobots({ host: site.host });
      await writeSnapshot({ siteId: site.id, dimension: 'robots', data, date });
      if (data.missing) log.warn(`  robots → missing (HTTP ${data.status})`);
      else log.ok(`  robots → ${data.summary?.allowed ?? 0} allowed · ${data.summary?.blocked ?? 0} blocked AI bots`);
    })());
  }
  if (sensorIds.includes('tls')) {
    tasks.push((async () => {
      log.info(`  tls …`);
      const data = await sensors.collectTls({ host: site.host });
      await writeSnapshot({ siteId: site.id, dimension: 'tls', data, date });
      if (data.error) log.err(`  tls → ${data.error}`);
      else log.ok(`  tls → ${data.protocol} · expires in ${data.daysUntilExpiry}d (${data.verdict})`);
    })());
  }
  if (sensorIds.includes('dns')) {
    tasks.push((async () => {
      log.info(`  dns …`);
      const data = await sensors.collectDns({ host: site.host });
      await writeSnapshot({ siteId: site.id, dimension: 'dns', data, date });
      log.ok(`  dns → A:${data.A?.records?.length ?? 0} CNAME:${data.CNAME?.records?.length ?? 0} MX:${data.MX?.records?.length ?? 0} (${data.verdict})`);
    })());
  }
  if (sensorIds.includes('og-quality')) {
    tasks.push((async () => {
      log.info(`  og …`);
      const data = await sensors.collectOgQuality({ host: site.host, routes: site.criticalRoutes });
      await writeSnapshot({ siteId: site.id, dimension: 'og', data, date });
      const issues = data.routes?.filter(r => r.issues?.length > 0).length ?? 0;
      log.ok(`  og → ${data.distinctImages ?? 0} distinct images · ${issues} routes with issues`);
    })());
  }
  if (sensorIds.includes('internal-links')) {
    tasks.push((async () => {
      log.info(`  links …`);
      const data = await sensors.collectInternalLinks({ host: site.host, routes: site.criticalRoutes });
      await writeSnapshot({ siteId: site.id, dimension: 'links', data, date });
      log.ok(`  links → ${data.orphans?.length ?? 0} orphans · ${data.hubs?.length ?? 0} hubs`);
    })());
  }
  if (sensorIds.includes('ai-citation')) {
    tasks.push((async () => {
      log.info(`  citation …`);
      const data = await sensors.collectAiCitation({
        host: site.host,
        targetQueries: site.targetQueries ?? [],
        brandTerms: [site.name],
      });
      await writeSnapshot({ siteId: site.id, dimension: 'citation', data, date });
      const s = data.summary;
      if (s?.probedQueries === 0) log.dim(`  citation → no probes yet (templates emitted)`);
      else log.ok(`  citation → ${s.greenQueries}/${s.probedQueries} queries green (${Math.round(s.successRate * 100)}%)`);
    })());
  }

  // Run sensors in parallel — they're independent
  await Promise.allSettled(tasks);
}

async function cmdScan() {
  const sensorIds = flags.sensors
    ? String(flags.sensors).split(',').map(s => s.trim())
    : SENSORS.map(s => s.id);

  let targets = [];
  if (flags.all) {
    targets = await loadSites();
  } else if (flags.site) {
    const site = await getSite(String(flags.site));
    if (!site) {
      log.err(`Site not found: ${flags.site}`);
      log.dim(`Run: sentinel sites`);
      process.exit(1);
    }
    targets = [site];
  } else {
    log.err('Specify --site <id> or --all');
    process.exit(1);
  }

  log.header(`Scan ${targets.length} site${targets.length > 1 ? 's' : ''} · ${sensorIds.join(', ')}`);
  for (const site of targets) {
    await runSensorsForSite(site, sensorIds);
  }
  log.ok(`Done. Snapshots: ${colors.dim(`data/snapshots/${isoDate()}/`)}`);
}

function readableMs(ms) {
  if (ms == null) return colors.gray('—');
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function cwvBadge(value, budget, lowerIsBetter = true) {
  if (value == null) return colors.gray('—');
  const ratio = lowerIsBetter ? value / budget : budget / value;
  if (ratio <= 1.0) return colors.green(String(Math.round(value)));
  if (ratio <= 1.25) return colors.yellow(String(Math.round(value)));
  return colors.red(String(Math.round(value)));
}

async function cmdStatus() {
  const sites = await loadSites();
  log.header('Portfolio status');
  for (const site of sites) {
    const cwv = await readLatestSnapshot({ siteId: site.id, dimension: 'cwv' });
    const deploys = await readLatestSnapshot({ siteId: site.id, dimension: 'deploys' });
    const crawl = await readLatestSnapshot({ siteId: site.id, dimension: 'crawl' });
    const freshness = await readLatestSnapshot({ siteId: site.id, dimension: 'freshness' });

    console.log('');
    console.log(`  ${colors.bold(site.name.padEnd(24))} ${colors.dim(site.host)}`);

    if (cwv?.data?.routes?.length) {
      const home = cwv.data.routes.find(r => r.route === '/' && r.device === 'mobile') ?? cwv.data.routes[0];
      if (home && home.cwv) {
        const lcp = cwvBadge(home.cwv.lcp, site.slo.lcp);
        const inp = cwvBadge(home.cwv.inp, site.slo.inp);
        const cls = home.cwv.cls != null ? cwvBadge(home.cwv.cls * 1000, site.slo.cls * 1000) : colors.gray('—');
        const perf = home.scores?.performance ?? 0;
        const perfBadge = perf >= site.slo.performance ? colors.green(perf) : perf >= 75 ? colors.yellow(perf) : colors.red(perf);
        console.log(`    cwv     LCP ${lcp}ms · INP ${inp}ms · CLS ${cls} · perf ${perfBadge}/100`);
      }
    } else {
      console.log(`    cwv     ${colors.gray('not yet scanned')}`);
    }

    if (deploys?.data && !deploys.data.skipped && deploys.data.latestProduction) {
      const lp = deploys.data.latestProduction;
      const state = lp.state === 'READY' ? colors.green('READY') : lp.state === 'ERROR' ? colors.red('ERROR') : colors.yellow(lp.state);
      console.log(`    deploy  ${state} · build ${readableMs(lp.durationMs)} · ${lp.sha?.slice(0, 7) ?? '—'}`);
    } else if (deploys?.data?.skipped) {
      console.log(`    deploy  ${colors.gray(`skipped — ${deploys.data.reason}`)}`);
    }

    if (crawl?.data?.routes?.length) {
      const okCount = crawl.data.routes.filter(r => r.status === 200).length;
      const total = crawl.data.routes.length;
      const badge = okCount === total ? colors.green(`${okCount}/${total}`) : colors.yellow(`${okCount}/${total}`);
      console.log(`    crawl   ${badge} routes 200`);
    }

    if (freshness?.data && !freshness.data.skipped && freshness.data.routes?.length) {
      const stale = freshness.data.routes.filter(r => r.verdict === 'yellow' || r.verdict === 'red').length;
      const badge = stale === 0 ? colors.green('all fresh') : colors.yellow(`${stale} stale`);
      console.log(`    fresh   ${badge}`);
    }
  }
  console.log('');
}

async function cmdAudit() {
  if (!flags.site) {
    log.err('Audit requires --site <id>');
    process.exit(1);
  }
  const site = await getSite(String(flags.site));
  if (!site) { log.err(`Site not found: ${flags.site}`); process.exit(1); }

  const { JUDGES } = await import('../../judges/index.mjs');
  const judgeIds = flags.judge ? [String(flags.judge)] : JUDGES.map(j => j.id);
  const autonomous = Boolean(flags.autonomous);
  const model = flags.model ? String(flags.model) : undefined;

  log.header(`Audit ${site.name} · ${judgeIds.length} judges${autonomous ? ' (autonomous)' : ''}`);

  if (!autonomous) {
    // Manual mode — load prompt + inputs, hand back to current Claude session
    const { loadJudgePrompt } = await import('../../judges/index.mjs');
    for (const id of judgeIds) {
      const judge = JUDGES.find(j => j.id === id);
      if (!judge) { log.warn(`Unknown judge: ${id}`); continue; }
      const prompt = await loadJudgePrompt(id);
      log.step(`${id} (${judge.needs.join(' + ')})`);
      log.dim(`  prompt loaded (${prompt.length} chars)`);
      const inputs = { site };
      for (const dim of judge.needs) {
        const snap = await readLatestSnapshot({ siteId: site.id, dimension: dim });
        if (!snap) {
          log.warn(`  missing snapshot: ${dim} — run \`sentinel scan --site ${site.id}\` first`);
          continue;
        }
        inputs[dim] = snap.data;
      }
      log.dim(`  inputs gathered: ${Object.keys(inputs).filter(k => k !== 'site').join(', ')}`);
      log.dim(`  → run autonomously: sentinel audit --site ${site.id} --judge ${id} --autonomous`);
    }
    return;
  }

  // Autonomous mode — call Claude API directly
  const { runJudge } = await import('../../judges/runner.mjs');
  let totalCost = 0;
  const startMs = Date.now();
  for (const id of judgeIds) {
    log.step(`${id}`);
    try {
      const result = await runJudge({ site, judgeId: id, model });
      if (result.skipped) {
        log.warn(`  skipped: ${result.reason}`);
        continue;
      }
      if (result.error) {
        log.err(`  ${result.error}`);
        if (result.raw) log.dim(`  raw: ${result.raw.slice(0, 200)}`);
        continue;
      }
      const v = result.verdict;
      const verdictColor = v.verdict === 'green' ? colors.green :
                           v.verdict === 'yellow' ? colors.yellow :
                           v.verdict === 'red' ? colors.red : colors.gray;
      const findingsCount = (v.findings?.length ?? 0) + (v.regressions?.length ?? 0) + (v.stale?.length ?? 0);
      log.ok(
        `  ${verdictColor(v.verdict?.toUpperCase() ?? 'UNKNOWN')} · ${findingsCount} findings · ` +
        `$${result.cost.totalUsd.toFixed(4)} · ${result.elapsedMs}ms`
      );
      if (v.headline) log.dim(`  ${v.headline}`);
      if (v.actions && v.actions.length > 0) {
        for (const a of v.actions.slice(0, 3)) log.dim(`    → ${a}`);
      }
      totalCost += result.cost.totalUsd;
    } catch (err) {
      log.err(`  ${err.message}`);
    }
  }
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  log.header(`Total: $${totalCost.toFixed(4)} · ${elapsed}s · ${judgeIds.length} judges`);
}

async function cmdBrief() {
  const date = String(flags.date ?? isoDate());
  log.header(`Daily brief · ${date}`);
  const result = await synthesizeBrief({ date });
  if (result.skipped) {
    log.warn(result.reason);
    return;
  }
  log.ok(`Wrote ${colors.cyan(result.path)}`);
  console.log('');
  console.log(result.markdown);
}

const dispatch = {
  help: cmdHelp,
  '--help': cmdHelp,
  '-h': cmdHelp,
  sites: cmdSites,
  doctor: cmdDoctor,
  scan: cmdScan,
  status: cmdStatus,
  audit: cmdAudit,
  brief: cmdBrief,
};

const fn = dispatch[cmd];
if (!fn) {
  log.err(`Unknown command: ${cmd}`);
  await cmdHelp();
  process.exit(1);
}
try {
  await fn();
} catch (err) {
  log.err(err.stack || err.message);
  process.exit(1);
}
