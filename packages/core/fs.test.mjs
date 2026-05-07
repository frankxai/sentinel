import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isoDate, isoStamp } from './fs.mjs';

test('isoDate: produces YYYY-MM-DD', () => {
  const d = isoDate(new Date('2026-05-07T14:23:45Z'));
  assert.equal(d, '2026-05-07');
});

test('isoDate: defaults to today', () => {
  const d = isoDate();
  assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
});

test('isoStamp: produces full ISO with seconds', () => {
  const s = isoStamp(new Date('2026-05-07T14:23:45Z'));
  assert.equal(s, '2026-05-07T14:23:45.000Z');
});
