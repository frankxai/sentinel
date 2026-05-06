/**
 * Filesystem helpers — snapshot writers, finding appenders, brief output.
 *
 * Snapshot path: data/snapshots/<YYYY-MM-DD>/<site-id>/<dimension>.json
 * Findings path: data/findings/<site-id>.jsonl   (append-only stream)
 * Briefs  path:  data/briefs/<YYYY-MM-DD>.md
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Repo root (3 levels up from packages/core/fs.mjs) */
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

export const DATA_DIR = path.join(REPO_ROOT, 'data');
export const SNAPSHOTS_DIR = path.join(DATA_DIR, 'snapshots');
export const FINDINGS_DIR = path.join(DATA_DIR, 'findings');
export const BASELINES_DIR = path.join(DATA_DIR, 'baselines');
export const BRIEFS_DIR = path.join(DATA_DIR, 'briefs');

/** ISO date in UTC (YYYY-MM-DD) — stable for filenames */
export function isoDate(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

/** ISO timestamp with seconds resolution (used in finding records) */
export function isoStamp(d = new Date()) {
  return d.toISOString();
}

async function ensureDir(p) {
  await fs.mkdir(p, { recursive: true });
}

/**
 * Write a snapshot for one (site, dimension) on a given date.
 * Overwrites if same dimension scanned twice in a day — that's fine.
 */
export async function writeSnapshot({ siteId, dimension, data, date = isoDate() }) {
  const dir = path.join(SNAPSHOTS_DIR, date, siteId);
  await ensureDir(dir);
  const file = path.join(dir, `${dimension}.json`);
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  return file;
}

/** Read latest snapshot for (site, dimension), walking back up to 30 days */
export async function readLatestSnapshot({ siteId, dimension }) {
  try {
    const dates = (await fs.readdir(SNAPSHOTS_DIR)).sort().reverse();
    for (const date of dates.slice(0, 30)) {
      const file = path.join(SNAPSHOTS_DIR, date, siteId, `${dimension}.json`);
      try {
        const raw = await fs.readFile(file, 'utf8');
        return { date, data: JSON.parse(raw) };
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  return null;
}

/** Append a finding (judge verdict) to the durable JSONL stream for a site */
export async function appendFinding({ siteId, finding }) {
  await ensureDir(FINDINGS_DIR);
  const file = path.join(FINDINGS_DIR, `${siteId}.jsonl`);
  const line = JSON.stringify({ at: isoStamp(), ...finding }) + '\n';
  await fs.appendFile(file, line, 'utf8');
}

/** Read recent findings for a site (default last 50) */
export async function readRecentFindings({ siteId, limit = 50 }) {
  const file = path.join(FINDINGS_DIR, `${siteId}.jsonl`);
  try {
    const raw = await fs.readFile(file, 'utf8');
    const lines = raw.trim().split('\n').filter(Boolean);
    return lines.slice(-limit).map(l => JSON.parse(l));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

/** Save/load baseline (per-site CWV reference for regression diff) */
export async function readBaseline(siteId) {
  const file = path.join(BASELINES_DIR, `${siteId}.json`);
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

export async function writeBaseline(siteId, data) {
  await ensureDir(BASELINES_DIR);
  const file = path.join(BASELINES_DIR, `${siteId}.json`);
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  return file;
}

export async function writeBrief({ date = isoDate(), markdown }) {
  await ensureDir(BRIEFS_DIR);
  const file = path.join(BRIEFS_DIR, `${date}.md`);
  await fs.writeFile(file, markdown, 'utf8');
  return file;
}
