#!/usr/bin/env node
/**
 * Test runner — uses Node's built-in test runner.
 * No deps. Walks packages/ for *.test.mjs and runs them in parallel.
 *
 * Usage:
 *   node scripts/test.mjs
 *   npm test
 */

import { spec } from 'node:test/reporters';
import { run } from 'node:test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

async function findTests(dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'data') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await findTests(full, out);
    else if (e.name.endsWith('.test.mjs')) out.push(full);
  }
  return out;
}

const files = await findTests(path.join(REPO_ROOT, 'packages'));
console.log(`Sentinel tests — ${files.length} test files`);
console.log('');

const stream = run({
  files,
  concurrency: true,
  timeout: 30_000,
});

let pass = 0, fail = 0;
stream.on('test:pass', () => pass++);
stream.on('test:fail', (t) => {
  fail++;
  console.error(`FAIL: ${t.name}`);
  if (t.details?.error) console.error(t.details.error.message);
});

stream.compose(spec).pipe(process.stdout);

stream.on('end', () => {
  console.log('');
  console.log(`Results: ${pass} pass · ${fail} fail`);
  process.exit(fail > 0 ? 1 : 0);
});
