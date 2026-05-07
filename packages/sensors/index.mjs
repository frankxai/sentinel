export { collectPSI } from './psi.mjs';
export { collectVercel } from './vercel.mjs';
export { collectGitHub } from './github.mjs';
export { collectCrawl } from './crawler.mjs';
export { collectSchema } from './schema.mjs';
export { collectFreshness } from './freshness.mjs';
export { collectSitemap } from './sitemap.mjs';
export { collectRobots } from './robots.mjs';
export { collectTls } from './tls.mjs';
export { collectDns } from './dns.mjs';
export { collectOgQuality } from './og-quality.mjs';
export { collectInternalLinks } from './internal-links.mjs';
export { collectAiCitation } from './ai-citation.mjs';

export const SENSORS = [
  { id: 'psi',         dimension: 'cwv',         label: 'PageSpeed Insights',  fast: false, needsApi: false },
  { id: 'vercel',      dimension: 'deploys',     label: 'Vercel deploys',      fast: true,  needsApi: true  },
  { id: 'github',      dimension: 'repo',        label: 'GitHub activity',     fast: true,  needsApi: false },
  { id: 'crawler',     dimension: 'crawl',       label: 'HTML crawler',        fast: true,  needsApi: false },
  { id: 'schema',      dimension: 'schema',      label: 'Schema validity',     fast: true,  needsApi: false },
  { id: 'freshness',   dimension: 'freshness',   label: 'Content freshness',   fast: true,  needsApi: false },
  { id: 'sitemap',     dimension: 'sitemap',     label: 'Sitemap audit',       fast: true,  needsApi: false },
  { id: 'robots',      dimension: 'robots',      label: 'Robots + AI crawlers', fast: true, needsApi: false },
  { id: 'tls',         dimension: 'tls',         label: 'TLS cert health',     fast: true,  needsApi: false },
  { id: 'dns',         dimension: 'dns',         label: 'DNS records',         fast: true,  needsApi: false },
  { id: 'og-quality',  dimension: 'og',          label: 'Open Graph quality',  fast: true,  needsApi: false },
  { id: 'internal-links', dimension: 'links',    label: 'Internal-link graph', fast: true,  needsApi: false },
  { id: 'ai-citation', dimension: 'citation',    label: 'AI engine citation', fast: false, needsApi: true  },
];
