export { collectPSI } from './psi.mjs';
export { collectVercel } from './vercel.mjs';
export { collectGitHub } from './github.mjs';
export { collectCrawl } from './crawler.mjs';
export { collectSchema } from './schema.mjs';
export { collectFreshness } from './freshness.mjs';

export const SENSORS = [
  { id: 'psi',         dimension: 'cwv',        label: 'PageSpeed Insights',  fn: 'collectPSI' },
  { id: 'vercel',      dimension: 'deploys',    label: 'Vercel deploys',      fn: 'collectVercel' },
  { id: 'github',      dimension: 'repo',       label: 'GitHub activity',     fn: 'collectGitHub' },
  { id: 'crawler',     dimension: 'crawl',      label: 'HTML crawler',        fn: 'collectCrawl' },
  { id: 'schema',      dimension: 'schema',     label: 'Schema validity',     fn: 'collectSchema' },
  { id: 'freshness',   dimension: 'freshness',  label: 'Content freshness',   fn: 'collectFreshness' },
];
