/**
 * Judge registry — names + their input dimensions.
 * The actual prompts live in .md files alongside; this module is the catalog.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promises as fs } from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const JUDGES = [
  { id: 'perf',         file: 'perf-judge.md',         needs: ['cwv', 'deploys'] },
  { id: 'seo',          file: 'seo-judge.md',          needs: ['crawl', 'schema'] },
  { id: 'copy',         file: 'copy-judge.md',         needs: ['crawl'] },
  { id: 'design',       file: 'design-judge.md',       needs: ['crawl'] },
  { id: 'a11y',         file: 'a11y-judge.md',         needs: ['cwv'] },
  { id: 'schema',       file: 'schema-judge.md',       needs: ['schema'] },
  { id: 'ai-citation',  file: 'ai-citation-judge.md',  needs: ['citation-probe'] },
  { id: 'freshness',    file: 'freshness-judge.md',    needs: ['freshness'] },
];

export async function loadJudgePrompt(judgeId) {
  const j = JUDGES.find(x => x.id === judgeId);
  if (!j) throw new Error(`Unknown judge: ${judgeId}`);
  const file = path.join(__dirname, j.file);
  return await fs.readFile(file, 'utf8');
}
