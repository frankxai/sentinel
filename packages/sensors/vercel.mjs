/**
 * Vercel sensor — last N deployments, build status, duration, region.
 * Requires VERCEL_TOKEN. Falls back gracefully when missing.
 *
 * Returns shape:
 *   {
 *     project: string,
 *     fetchedAt: ISO,
 *     latestProduction: { state, buildingAt, readyAt, durationMs, sha, region },
 *     last7: [ {state, sha, durationMs, createdAt} ],
 *     stats: { avgDurationMs, failures7d, deployCount7d }
 *   }
 */

import { capabilities } from '../core/env.mjs';

const VERCEL_API = 'https://api.vercel.com';

async function vfetch(path, token, teamId) {
  const url = new URL(`${VERCEL_API}${path}`);
  if (teamId) url.searchParams.set('teamId', teamId);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Vercel API ${res.status}: ${body.slice(0, 200)}`);
  }
  return await res.json();
}

export async function collectVercel({ projectId, projectSlug }) {
  const caps = capabilities();
  if (!caps.vercel) {
    return { skipped: true, reason: 'VERCEL_TOKEN not set' };
  }

  const token = process.env.VERCEL_TOKEN;
  const teamId = process.env.VERCEL_TEAM_ID || undefined;

  // Resolve project ID if only slug given
  let pid = projectId;
  if (!pid && projectSlug) {
    try {
      const proj = await vfetch(`/v9/projects/${projectSlug}`, token, teamId);
      pid = proj.id;
    } catch (e) {
      return { skipped: true, reason: `Project lookup failed: ${e.message}` };
    }
  }
  if (!pid) return { skipped: true, reason: 'No projectId or slug' };

  // List recent deployments (last 7 days, max 20)
  const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let deployments = [];
  try {
    const data = await vfetch(
      `/v6/deployments?projectId=${pid}&limit=20&since=${since}`,
      token,
      teamId
    );
    deployments = data.deployments ?? [];
  } catch (e) {
    return { skipped: true, reason: `Deployments fetch failed: ${e.message}` };
  }

  const productionDeploys = deployments.filter(d => d.target === 'production');
  const latest = productionDeploys[0];

  const last7 = deployments.slice(0, 20).map(d => ({
    state: d.state ?? d.readyState,
    sha: d.meta?.githubCommitSha ?? null,
    durationMs:
      d.ready && d.buildingAt ? d.ready - d.buildingAt :
      d.ready && d.createdAt ? d.ready - d.createdAt : null,
    createdAt: new Date(d.createdAt ?? d.created ?? 0).toISOString(),
    target: d.target ?? null,
  }));

  const successful = last7.filter(d => d.state === 'READY' && d.durationMs);
  const avgDurationMs = successful.length
    ? Math.round(successful.reduce((s, d) => s + d.durationMs, 0) / successful.length)
    : null;
  const failures7d = last7.filter(d => d.state === 'ERROR' || d.state === 'CANCELED').length;

  return {
    project: projectSlug ?? pid,
    fetchedAt: new Date().toISOString(),
    latestProduction: latest ? {
      state: latest.state ?? latest.readyState,
      buildingAt: latest.buildingAt ? new Date(latest.buildingAt).toISOString() : null,
      readyAt: latest.ready ? new Date(latest.ready).toISOString() : null,
      durationMs: latest.ready && latest.buildingAt ? latest.ready - latest.buildingAt : null,
      sha: latest.meta?.githubCommitSha ?? null,
      url: latest.url ? `https://${latest.url}` : null,
    } : null,
    last7,
    stats: {
      avgDurationMs,
      failures7d,
      deployCount7d: last7.length,
    },
  };
}
