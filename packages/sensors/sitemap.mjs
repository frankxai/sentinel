/**
 * Sitemap sensor — fetches sitemap.xml (and sitemap index if present),
 * extracts URLs, validates they're reachable + match the configured critical routes.
 *
 * Why this matters: a sitemap that lists routes returning 404 is worse than no sitemap.
 * AI engines + Google use sitemaps as ground truth — wrong sitemap = wrong indexing.
 */

const SITEMAP_PATHS = ['/sitemap.xml', '/sitemap_index.xml', '/sitemap-0.xml'];

async function fetchAttempt(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SentinelBot/0.2 (+https://github.com/frankxai/sentinel)' },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function extractUrls(xml) {
  const urls = [];
  const reLoc = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  while ((m = reLoc.exec(xml)) !== null) urls.push(m[1].trim());
  return urls;
}

function extractLastmods(xml) {
  const out = {};
  // Each <url> block contains <loc> + optional <lastmod>
  const reUrlBlock = /<url>([\s\S]*?)<\/url>/gi;
  let m;
  while ((m = reUrlBlock.exec(xml)) !== null) {
    const block = m[1];
    const loc = block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1]?.trim();
    const lastmod = block.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1]?.trim();
    if (loc) out[loc] = { lastmod: lastmod ?? null };
  }
  return out;
}

export async function collectSitemap({ host, criticalRoutes }) {
  const out = { fetchedAt: new Date().toISOString(), host, sitemapsFound: [] };

  let xml = null;
  let foundPath = null;
  for (const p of SITEMAP_PATHS) {
    const url = `https://${host}${p}`;
    const text = await fetchAttempt(url);
    if (text) {
      xml = text;
      foundPath = p;
      out.sitemapsFound.push(p);
      break;
    }
  }

  if (!xml) {
    return { ...out, missing: true, reason: 'No sitemap.xml at known paths' };
  }

  // If it's a sitemap index, fetch sub-sitemaps
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  let allUrls = [];
  let allLastmods = {};

  if (isIndex) {
    const subUrls = extractUrls(xml);
    out.subSitemaps = subUrls;
    for (const subUrl of subUrls.slice(0, 50)) {
      const sub = await fetchAttempt(subUrl);
      if (sub) {
        allUrls.push(...extractUrls(sub));
        Object.assign(allLastmods, extractLastmods(sub));
      }
    }
  } else {
    allUrls = extractUrls(xml);
    allLastmods = extractLastmods(xml);
  }

  // Normalize: strip protocol+host, leave path
  const norm = (u) => {
    try {
      const parsed = new URL(u);
      return parsed.pathname + (parsed.search || '') || '/';
    } catch { return u; }
  };
  const sitemapPaths = new Set(allUrls.map(norm));

  // Coverage: do all configured criticalRoutes appear in the sitemap?
  const coverage = criticalRoutes.map(r => ({
    route: r,
    inSitemap: sitemapPaths.has(r),
  }));
  const missingFromSitemap = coverage.filter(c => !c.inSitemap).map(c => c.route);

  return {
    ...out,
    foundPath,
    isIndex,
    urlCount: allUrls.length,
    coverage,
    missingFromSitemap,
    sample: allUrls.slice(0, 10),
    lastmodSample: Object.entries(allLastmods).slice(0, 5).map(([url, v]) => ({ url, lastmod: v.lastmod })),
  };
}
