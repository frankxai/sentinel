/**
 * Freshness sensor — walks a local repo (if available) and records last-modified
 * dates per route, then evaluates against per-site freshness rules.
 *
 * Falls back to last-commit via git log if file mtimes are stale (CI checkouts).
 */

import { execSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

function safeGit(args, cwd) {
  try {
    return execSync(`git ${args}`, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/**
 * Map a route to a content file path (heuristic for Next.js App Router).
 * /papa/ → app/papa/page.tsx OR content/papa.md OR similar
 */
async function resolveRouteToFile(localPath, route) {
  const candidates = [
    `app${route}/page.tsx`,
    `app${route}/page.mdx`,
    `app${route}page.tsx`,
    `app${route}/index.tsx`,
    `pages${route}.tsx`,
    `pages${route}/index.tsx`,
    `content${route}.mdx`,
    `content${route}.md`,
    `content${route}/index.mdx`,
  ];
  for (const c of candidates) {
    const full = path.join(localPath, c);
    try {
      await fs.access(full);
      return c;
    } catch { /* try next */ }
  }
  return null;
}

function pickRule(route, rules) {
  return rules.find(r => route.startsWith(r.pattern)) ?? null;
}

export async function collectFreshness({ siteId, localPath, routes, freshnessRules }) {
  const out = { fetchedAt: new Date().toISOString(), siteId, routes: [] };

  if (!localPath) {
    return { skipped: true, reason: 'No localPath configured' };
  }
  try {
    await fs.access(localPath);
  } catch {
    return { skipped: true, reason: `Local path not accessible: ${localPath}` };
  }

  for (const route of routes) {
    const file = await resolveRouteToFile(localPath, route);
    const rule = pickRule(route, freshnessRules);
    if (!file) {
      out.routes.push({
        route, file: null, rule: rule?.pattern ?? null,
        verdict: 'unknown', reason: 'No matching file found',
      });
      continue;
    }

    // Last-commit date (Unix epoch)
    const lastCommitIso = safeGit(`log -1 --format=%cI -- "${file}"`, localPath);
    const lastCommit = lastCommitIso ? new Date(lastCommitIso) : null;
    const ageDays = lastCommit
      ? Math.floor((Date.now() - lastCommit.getTime()) / 86400000)
      : null;

    let verdict = 'green';
    if (rule?.maxAgeDays === null) {
      verdict = 'green'; // never stale
    } else if (rule && ageDays !== null && ageDays > rule.maxAgeDays) {
      verdict = ageDays > rule.maxAgeDays * 2 ? 'red' : 'yellow';
    }

    out.routes.push({
      route,
      file,
      lastCommit: lastCommitIso,
      ageDays,
      rule: rule ? { pattern: rule.pattern, maxAgeDays: rule.maxAgeDays, reason: rule.reason } : null,
      verdict,
    });
  }
  return out;
}
