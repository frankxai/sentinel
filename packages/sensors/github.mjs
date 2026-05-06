/**
 * GitHub sensor — last commit, PR backlog, CI status.
 * Requires GITHUB_TOKEN. Public repos work without token (rate-limited).
 *
 * Returns shape:
 *   {
 *     repo: 'owner/name',
 *     fetchedAt: ISO,
 *     defaultBranch: { sha, message, author, committedAt },
 *     prs: { open, draft, ready, oldestDays },
 *     workflowsLast7: [ {name, status, conclusion, createdAt} ],
 *     stats: { commits7d, prMergeMedianHours }
 *   }
 */

const GH_API = 'https://api.github.com';

async function ghfetch(path, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${GH_API}${path}`, { headers });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GitHub ${res.status} ${path}: ${body.slice(0, 200)}`);
  }
  return await res.json();
}

export async function collectGitHub({ repo, branch = 'main' }) {
  const token = process.env.GITHUB_TOKEN;
  const out = { repo, fetchedAt: new Date().toISOString() };

  try {
    // Default branch tip
    const branchData = await ghfetch(`/repos/${repo}/branches/${branch}`, token);
    out.defaultBranch = {
      sha: branchData.commit?.sha ?? null,
      message: branchData.commit?.commit?.message?.split('\n')[0] ?? null,
      author: branchData.commit?.commit?.author?.name ?? null,
      committedAt: branchData.commit?.commit?.committer?.date ?? null,
    };
  } catch (e) {
    out.defaultBranchError = e.message;
  }

  try {
    // Open PRs
    const prs = await ghfetch(`/repos/${repo}/pulls?state=open&per_page=100`, token);
    const drafts = prs.filter(p => p.draft).length;
    const ready = prs.length - drafts;
    const oldestDays = prs.length
      ? Math.round((Date.now() - new Date(prs[prs.length - 1].created_at).getTime()) / 86400000)
      : 0;
    out.prs = { open: prs.length, draft: drafts, ready, oldestDays };
  } catch (e) {
    out.prsError = e.message;
  }

  try {
    // Recent workflow runs (last 30, filter to 7d)
    const since = Date.now() - 7 * 86400000;
    const data = await ghfetch(`/repos/${repo}/actions/runs?per_page=30&branch=${branch}`, token);
    const runs = (data.workflow_runs ?? [])
      .filter(r => new Date(r.created_at).getTime() > since)
      .map(r => ({
        name: r.name,
        status: r.status,
        conclusion: r.conclusion,
        createdAt: r.created_at,
        durationMs: r.updated_at && r.created_at
          ? new Date(r.updated_at).getTime() - new Date(r.created_at).getTime()
          : null,
      }));
    out.workflowsLast7 = runs;
    const failed = runs.filter(r => r.conclusion === 'failure').length;
    out.stats = {
      runs7d: runs.length,
      ciFailures7d: failed,
      ciFailureRate: runs.length ? +(failed / runs.length).toFixed(2) : 0,
    };
  } catch (e) {
    out.workflowsError = e.message;
  }

  try {
    // Commits in last 7 days
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const commits = await ghfetch(
      `/repos/${repo}/commits?sha=${branch}&since=${since}&per_page=100`,
      token
    );
    out.stats = { ...(out.stats ?? {}), commits7d: commits.length };
  } catch (e) {
    /* swallow — secondary metric */
  }

  return out;
}
