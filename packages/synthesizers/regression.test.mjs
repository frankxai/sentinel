import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sparkline } from './regression.mjs';

test('sparkline: empty input', () => {
  assert.equal(sparkline([]), '·');
  assert.equal(sparkline(null), '·');
});

test('sparkline: single value renders one block', () => {
  const out = sparkline([5]);
  assert.equal(out.length, 1);
  // Single value → min=max → renders a block
  assert.match(out, /^[▁-█]$/);
});

test('sparkline: ascending series renders ascending blocks', () => {
  const out = sparkline([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(out.length, 8);
  // First block should be lowest, last highest
  assert.equal(out[0], '▁');
  assert.equal(out[out.length - 1], '█');
});

test('sparkline: nulls render as space', () => {
  const out = sparkline([1, null, 3]);
  assert.equal(out.length, 3);
  assert.equal(out[1], ' ');
});

test('sparkline: stable values render same block', () => {
  const out = sparkline([5, 5, 5, 5]);
  // All same value → identical blocks
  assert.equal(new Set(out.split('')).size, 1);
});
