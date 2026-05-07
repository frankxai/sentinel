import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSites, getSite, sitesByTag } from './sites.mjs';

test('loadSites: returns array', async () => {
  const sites = await loadSites();
  assert.ok(Array.isArray(sites));
  assert.ok(sites.length > 0, 'expected at least one site');
});

test('loadSites: each site has required keys', async () => {
  const sites = await loadSites();
  const required = ['id', 'name', 'host', 'criticalRoutes', 'slo'];
  for (const site of sites) {
    for (const key of required) {
      assert.ok(key in site, `site ${site.id} missing required key: ${key}`);
    }
  }
});

test('loadSites: each site has SLO with full budget', async () => {
  const sites = await loadSites();
  const sloKeys = ['performance', 'lcp', 'inp', 'cls', 'tbt'];
  for (const site of sites) {
    for (const key of sloKeys) {
      assert.ok(typeof site.slo[key] === 'number', `site ${site.id} slo.${key} not number`);
    }
  }
});

test('loadSites: ids are unique', async () => {
  const sites = await loadSites();
  const ids = sites.map(s => s.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate site ids');
});

test('getSite: returns matching site', async () => {
  const site = await getSite('frankx-ai');
  assert.ok(site);
  // Host is the canonical (www-prefixed for FrankX); apex is in altHosts
  assert.match(site.host, /frankx\.ai$/);
});

test('getSite: returns undefined for unknown id', async () => {
  const site = await getSite('nonexistent-site');
  assert.equal(site, undefined);
});

test('sitesByTag: filters correctly', async () => {
  const flagship = await sitesByTag('flagship');
  assert.ok(flagship.every(s => s.tags?.includes('flagship')));
});
