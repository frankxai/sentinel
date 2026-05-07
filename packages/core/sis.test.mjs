import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFinding, searchFindings, recallSimilar } from './sis.mjs';

test('writeFinding: skips gracefully when SIS_ROOT not set', async () => {
  const original = process.env.SIS_ROOT;
  delete process.env.SIS_ROOT;
  const result = await writeFinding({
    site: 'test-site',
    judge: 'perf',
    verdict: { verdict: 'green', headline: 'all good' },
  });
  assert.equal(result.skipped, true);
  if (original) process.env.SIS_ROOT = original;
});

test('searchFindings: skips gracefully when SIS_ROOT not set', async () => {
  const original = process.env.SIS_ROOT;
  delete process.env.SIS_ROOT;
  const result = await searchFindings({ subjectPrefix: 'frankx-ai/' });
  assert.equal(result.skipped, true);
  assert.deepEqual(result.findings, []);
  if (original) process.env.SIS_ROOT = original;
});

test('recallSimilar: returns empty array when SIS unavailable', async () => {
  const original = process.env.SIS_ROOT;
  delete process.env.SIS_ROOT;
  const result = await recallSimilar({ site: 'frankx-ai', route: '/papa', metric: 'inp' });
  assert.deepEqual(result.similar, []);
  if (original) process.env.SIS_ROOT = original;
});
