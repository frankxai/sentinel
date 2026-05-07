/**
 * Manual probe — for engines that don't have public APIs (or have prohibitive rate limits):
 *   - Google AI Overviews
 *   - ChatGPT Search
 *   - Claude with search
 *
 * The probe writes a TODO file at data/probes/manual/<date>/<query-slug>.md with
 * the query + an empty schema. Frank pastes the AI answer + cited URLs from the
 * web UI. Sentinel then ingests the file as if it had been API-fetched.
 *
 * This is "human-in-the-loop probing" — a deliberate choice: the API costs
 * for the engines that don't have free tiers exceed the value at scale-of-one creator.
 * For a portfolio of 6 sites × 5 queries × weekly probe, that's 30 manual paste
 * actions per week — 5 minutes of work for the most valuable signal in the system.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, isoDate } from '../core/fs.mjs';

const MANUAL_DIR = path.join(REPO_ROOT, 'data', 'probes', 'manual');

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

export async function emitManualProbeTemplate({ query, engine, date = isoDate() }) {
  const dir = path.join(MANUAL_DIR, date);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${engine}-${slug(query)}.md`);

  const template = `---
engine: ${engine}
query: "${query}"
date: ${date}
status: pending
---

# ${engine} probe — ${query}

**Instructions:**
1. Open ${engine === 'aio' ? 'https://google.com' : engine === 'chatgpt' ? 'https://chatgpt.com' : 'https://claude.ai'} in incognito (or signed-in)
2. Paste the query above
3. ${engine === 'aio' ? 'Look at the AI Overview answer (if present)' : 'Read the answer'}
4. Fill the sections below
5. Sentinel ingests this file on next \`sentinel ingest-probes\`

## Answer

<!-- paste the AI answer here -->

## Citations (in order)

<!-- paste each cited URL on its own line, in order shown by the engine -->

## Brand mentioned in answer body? (yes/no)

## Sentiment (positive/neutral/negative)

## Notes

<!-- optional — anything unusual -->
`;

  await fs.writeFile(file, template, 'utf8');
  return file;
}

/**
 * Read all completed manual probe templates for a date and convert to probe records.
 * "Completed" = status is no longer "pending" + Answer section is non-empty.
 */
export async function ingestManualProbes({ date = isoDate() } = {}) {
  const dir = path.join(MANUAL_DIR, date);
  try {
    const files = await fs.readdir(dir);
    const records = [];
    for (const file of files) {
      if (!file.endsWith('.md')) continue;
      const raw = await fs.readFile(path.join(dir, file), 'utf8');
      // Parse the front matter
      const fmMatch = raw.match(/^---\n([\s\S]*?)\n---/);
      const frontMatter = {};
      if (fmMatch) {
        for (const line of fmMatch[1].split('\n')) {
          const m = line.match(/^(\w+):\s*"?([^"]*)"?$/);
          if (m) frontMatter[m[1]] = m[2];
        }
      }
      if (frontMatter.status === 'pending') continue;

      // Extract sections
      const answerMatch = raw.match(/##\s*Answer\s*\n([\s\S]*?)(?=\n##\s|$)/);
      const citationsMatch = raw.match(/##\s*Citations[^\n]*\n([\s\S]*?)(?=\n##\s|$)/);
      const brandMatch = raw.match(/##\s*Brand mentioned[^\n]*\n([\s\S]*?)(?=\n##\s|$)/);
      const sentimentMatch = raw.match(/##\s*Sentiment[^\n]*\n([\s\S]*?)(?=\n##\s|$)/);

      const answer = (answerMatch?.[1] ?? '').replace(/<!--[\s\S]*?-->/g, '').trim();
      if (!answer) continue;

      const citations = (citationsMatch?.[1] ?? '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .split('\n').map(s => s.trim()).filter(s => s.startsWith('http'));
      const brandMentioned = /\byes\b/i.test(brandMatch?.[1] ?? '');
      const sentiment = (sentimentMatch?.[1] ?? '').replace(/<!--[\s\S]*?-->/g, '').trim().toLowerCase();

      records.push({
        engine: frontMatter.engine,
        query: frontMatter.query,
        date: frontMatter.date,
        answer,
        citations,
        brandMentioned,
        sentiment: ['positive', 'neutral', 'negative'].find(s => sentiment.includes(s)) ?? null,
        sourceFile: file,
      });
    }
    return records;
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}
