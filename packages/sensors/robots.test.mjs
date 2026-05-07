import { test } from 'node:test';
import assert from 'node:assert/strict';

// Module under test: robots.mjs (pure parser is internal — we test via behavior)
// For pure parser unit tests we'd export `parseRobots`; for now we test the public sensor.
// This test focuses on the schema of what the sensor emits when robots is present/absent.

test('robots sensor: schema sanity check', async () => {
  const { collectRobots } = await import('./robots.mjs');
  // We can't easily mock fetch in node:test without deps — so we just check the module exports.
  assert.equal(typeof collectRobots, 'function');
});
