import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJson } from './runner.mjs';
import { computeCost, buildCachedSystem } from './anthropic-client.mjs';

test('extractJson: empty input', () => {
  assert.equal(extractJson(''), null);
  assert.equal(extractJson(null), null);
});

test('extractJson: bare JSON object', () => {
  const obj = extractJson('{"verdict":"green","headline":"all good"}');
  assert.deepEqual(obj, { verdict: 'green', headline: 'all good' });
});

test('extractJson: fenced JSON with prose preamble', () => {
  const text = `Here's my analysis:\n\n\`\`\`json\n{"verdict":"yellow","findings":[]}\n\`\`\`\n\nDone.`;
  const obj = extractJson(text);
  assert.deepEqual(obj, { verdict: 'yellow', findings: [] });
});

test('extractJson: unfenced with prose preamble', () => {
  const text = `Looking at the data, my verdict is:\n{"verdict":"red"}\n— Claude`;
  const obj = extractJson(text);
  assert.deepEqual(obj, { verdict: 'red' });
});

test('extractJson: invalid JSON returns null', () => {
  assert.equal(extractJson('not json at all'), null);
  assert.equal(extractJson('{ broken: yes }'), null);
});

test('computeCost: zero usage', () => {
  const c = computeCost('claude-sonnet-4-6', { input_tokens: 0, output_tokens: 0 });
  assert.equal(c.totalUsd, 0);
});

test('computeCost: input + output tokens for Sonnet 4.6', () => {
  const c = computeCost('claude-sonnet-4-6', {
    input_tokens: 1_000_000, output_tokens: 1_000_000,
  });
  // Sonnet 4.6: $3 input + $15 output per million
  assert.equal(c.inputUsd, 3);
  assert.equal(c.outputUsd, 15);
  assert.equal(c.totalUsd, 18);
});

test('computeCost: cache_read tokens are 1/10 of input price', () => {
  const c = computeCost('claude-sonnet-4-6', {
    cache_read_input_tokens: 1_000_000,
  });
  // Sonnet cache read is 0.30/M
  assert.equal(c.cacheReadUsd, 0.30);
});

test('computeCost: unknown model falls back to default', () => {
  const c = computeCost('claude-future-99', { input_tokens: 1_000_000 });
  assert.ok(c.totalUsd > 0);
});

test('buildCachedSystem: places cache_control on last block only', () => {
  const blocks = buildCachedSystem(['first', 'second', 'last']);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].cache_control, undefined);
  assert.equal(blocks[1].cache_control, undefined);
  assert.deepEqual(blocks[2].cache_control, { type: 'ephemeral' });
});

test('buildCachedSystem: filters falsy blocks', () => {
  const blocks = buildCachedSystem(['first', null, undefined, 'second']);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].text, 'first');
  assert.equal(blocks[1].text, 'second');
});
