import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateJsonLd } from './schema.mjs';

test('validateJsonLd: returns empty for empty input', () => {
  assert.deepEqual(validateJsonLd([]), []);
});

test('validateJsonLd: parses valid Article block', () => {
  const article = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: 'Test',
    author: { '@type': 'Person', name: 'X' },
    datePublished: '2026-05-07',
  });
  const out = validateJsonLd([article]);
  assert.ok(out.length >= 1);
  const articleBlock = out.find(b => b.type === 'Article');
  assert.ok(articleBlock, 'Article block must be present');
  assert.equal(articleBlock.valid, true);
  assert.equal(articleBlock.known, true);
});

test('validateJsonLd: flags missing required fields on Article', () => {
  const broken = JSON.stringify({ '@type': 'Article', headline: 'no author no date' });
  const out = validateJsonLd([broken]);
  const block = out.find(b => b.type === 'Article');
  assert.equal(block.valid, false);
  assert.ok(block.missing.includes('author'));
  assert.ok(block.missing.includes('datePublished'));
});

test('validateJsonLd: catches invalid JSON', () => {
  const out = validateJsonLd(['{ not valid json }']);
  assert.equal(out.length, 1);
  assert.equal(out[0].valid, false);
  assert.match(out[0].error, /JSON parse/);
});

test('validateJsonLd: walks @graph', () => {
  const graph = JSON.stringify({
    '@graph': [
      { '@type': 'Article', headline: 'a', author: 'b', datePublished: '2026-05-07' },
      { '@type': 'BreadcrumbList', itemListElement: [] },
    ],
  });
  const out = validateJsonLd([graph]);
  assert.ok(out.find(b => b.type === 'Article' && b.valid));
  assert.ok(out.find(b => b.type === 'BreadcrumbList' && b.valid));
});

test('validateJsonLd: marks unknown types as known=false but valid=true', () => {
  const custom = JSON.stringify({ '@type': 'CustomThing', name: 'x' });
  const out = validateJsonLd([custom]);
  assert.equal(out[0].known, false);
  assert.equal(out[0].valid, true);
});
