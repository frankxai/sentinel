/**
 * SIS (Starlight Intelligence System) write integration.
 *
 * Sentinel findings flow to SIS Memory Palace as durable, contradictable
 * memory entries. This is what turns Sentinel from a logging tool into
 * a learning system: future scans can recall past patterns
 * ("this INP regression on /papa pattern-matches the March incident on /library").
 *
 * Two integration paths (Sentinel uses whichever is available):
 *   1. SIS MCP server — when running inside Claude Code with mcp__sis tools available
 *   2. SIS_ROOT filesystem — direct write to memory/<type>/<subject>.md
 *
 * Without SIS_ROOT or MCP, this module gracefully no-ops.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { isoStamp } from './fs.mjs';

function getSisRoot() {
  return process.env.SIS_ROOT || null;
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Append an entry to SIS via filesystem (when SIS MCP is not directly available).
 * Schema follows SIS conventions: typed entries with frontmatter + body.
 */
async function appendEntryFs({ type, subject, body, refs = [], tags = [] }) {
  const root = getSisRoot();
  if (!root) return { skipped: true, reason: 'SIS_ROOT not set' };

  const safeSubject = slug(subject).slice(0, 80);
  const filename = `${isoStamp().replace(/[:.]/g, '-')}-${safeSubject}.md`;
  const dir = path.join(root, 'memory', type);
  await fs.mkdir(dir, { recursive: true });

  const content = `---
type: ${type}
subject: ${subject}
at: ${isoStamp()}
source: sentinel
${tags.length > 0 ? `tags: [${tags.join(', ')}]` : ''}
${refs.length > 0 ? `refs:\n${refs.map(r => `  - ${r}`).join('\n')}` : ''}
---

${body}
`;

  const file = path.join(dir, filename);
  await fs.writeFile(file, content, 'utf8');
  return { ok: true, path: file };
}

/**
 * Public API: write a finding to SIS.
 * Used by judges/runner.mjs after each judge emits a verdict.
 *
 * Type taxonomy (suggested):
 *   audit-finding     — judge verdict on a specific dimension
 *   regression        — measured value worsened vs baseline
 *   improvement       — measured value improved vs baseline
 *   citation-snapshot — AI engine citation point-in-time
 *   exception         — confirmed-deliberate deviation from standard
 */
export async function writeFinding({ type = 'audit-finding', site, judge, verdict, snapshotRef }) {
  const subject = `${site}/${judge}`;
  const headline = verdict?.headline ?? 'No headline';
  const findingsCount =
    (verdict?.findings?.length ?? 0) +
    (verdict?.regressions?.length ?? 0) +
    (verdict?.stale?.length ?? 0);

  const body = [
    `## Verdict: ${verdict?.verdict ?? 'unknown'}`,
    '',
    `> ${headline}`,
    '',
    `**Findings:** ${findingsCount}`,
    '',
    verdict?.actions && verdict.actions.length > 0
      ? `**Actions:**\n${verdict.actions.map(a => `- ${a}`).join('\n')}`
      : '',
    '',
    '<details>',
    '<summary>Full verdict</summary>',
    '',
    '```json',
    JSON.stringify(verdict, null, 2),
    '```',
    '',
    '</details>',
  ].filter(Boolean).join('\n');

  return await appendEntryFs({
    type,
    subject,
    body,
    refs: snapshotRef ? [snapshotRef] : [],
    tags: ['sentinel', site, judge, verdict?.verdict],
  });
}

/**
 * Search SIS for past findings matching a subject prefix.
 * Used for pattern recall: "have we seen INP regression on this route before?"
 *
 * For v0.1 we read filesystem; v0.2 will switch to MCP search when available.
 */
export async function searchFindings({ subjectPrefix, type = 'audit-finding', limit = 20 }) {
  const root = getSisRoot();
  if (!root) return { skipped: true, reason: 'SIS_ROOT not set', findings: [] };

  const dir = path.join(root, 'memory', type);
  try {
    const files = await fs.readdir(dir);
    const matches = [];
    for (const file of files.sort().reverse().slice(0, 100)) {
      const full = path.join(dir, file);
      const raw = await fs.readFile(full, 'utf8');
      const subjectMatch = raw.match(/^subject:\s*(.+)$/m);
      if (subjectMatch && subjectMatch[1].trim().startsWith(subjectPrefix)) {
        matches.push({ file: full, raw });
        if (matches.length >= limit) break;
      }
    }
    return { ok: true, findings: matches };
  } catch (e) {
    if (e.code === 'ENOENT') return { ok: true, findings: [] };
    throw e;
  }
}

/**
 * Detect whether this finding pattern-matches past incidents.
 * Returns an array of past finding refs that share metric + route.
 */
export async function recallSimilar({ site, route, metric }) {
  const root = getSisRoot();
  if (!root) return { skipped: true, similar: [] };

  const search = await searchFindings({ subjectPrefix: `${site}/` });
  if (!search.ok || !search.findings) return { similar: [] };

  const matches = search.findings.filter(f => {
    return f.raw.includes(`"route": "${route}"`) && f.raw.includes(`"metric": "${metric}"`);
  });
  return { similar: matches };
}
