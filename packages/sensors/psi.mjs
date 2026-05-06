/**
 * PageSpeed Insights sensor — CWV + Lighthouse 4 scores per route per device.
 *
 * Free tier: 25k/day without key, raised to 25k/100sec with key.
 * Returns shape:
 *   {
 *     fetchedAt: ISO,
 *     routes: [
 *       { route, device, scores: {performance, accessibility, bestPractices, seo},
 *         cwv: {lcp, inp, cls, fcp, ttfb}, audits: {...top issues} }
 *     ]
 *   }
 *
 * Usage: collectPSI({ host, routes }) → snapshot data
 */

import { capabilities } from '../core/env.mjs';

const PSI_BASE = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

async function fetchOne(url, device, apiKey) {
  const params = new URLSearchParams({
    url,
    strategy: device,
    category: 'performance',
  });
  // PSI accepts repeated category
  for (const c of ['accessibility', 'best-practices', 'seo']) {
    params.append('category', c);
  }
  if (apiKey) params.set('key', apiKey);

  const res = await fetch(`${PSI_BASE}?${params}`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`PSI ${res.status} for ${url} (${device}): ${body.slice(0, 200)}`);
  }
  return await res.json();
}

function extractScores(data) {
  const cats = data?.lighthouseResult?.categories ?? {};
  return {
    performance: Math.round((cats.performance?.score ?? 0) * 100),
    accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
    bestPractices: Math.round((cats['best-practices']?.score ?? 0) * 100),
    seo: Math.round((cats.seo?.score ?? 0) * 100),
  };
}

function extractCWV(data) {
  // Prefer field data (RUM via Chrome UX Report) when present
  const field = data?.loadingExperience?.metrics ?? {};
  const lab = data?.lighthouseResult?.audits ?? {};

  return {
    source: Object.keys(field).length > 0 ? 'field' : 'lab',
    lcp:
      field.LARGEST_CONTENTFUL_PAINT_MS?.percentile ??
      lab['largest-contentful-paint']?.numericValue ??
      null,
    inp:
      field.INTERACTION_TO_NEXT_PAINT?.percentile ??
      lab['interaction-to-next-paint']?.numericValue ??
      null,
    cls: (() => {
      const fieldCls = field.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
      if (fieldCls != null) return fieldCls / 100;
      return lab['cumulative-layout-shift']?.numericValue ?? null;
    })(),
    fcp:
      field.FIRST_CONTENTFUL_PAINT_MS?.percentile ??
      lab['first-contentful-paint']?.numericValue ??
      null,
    ttfb:
      field.EXPERIMENTAL_TIME_TO_FIRST_BYTE?.percentile ??
      lab['server-response-time']?.numericValue ??
      null,
  };
}

function extractTopAudits(data) {
  const audits = data?.lighthouseResult?.audits ?? {};
  const opportunities = Object.values(audits)
    .filter(a => a?.details?.type === 'opportunity' && a.score !== null && a.score < 0.9)
    .map(a => ({
      id: a.id,
      title: a.title,
      score: a.score,
      savingsMs: a.numericValue ?? null,
    }))
    .sort((a, b) => (b.savingsMs ?? 0) - (a.savingsMs ?? 0))
    .slice(0, 5);
  return opportunities;
}

export async function collectPSI({ host, routes, apiKey, devices = ['mobile', 'desktop'] }) {
  const caps = capabilities();
  if (!caps.psi) {
    return { skipped: true, reason: 'PSI unavailable' };
  }
  const key = apiKey ?? process.env.PSI_API_KEY;
  const out = { fetchedAt: new Date().toISOString(), routes: [] };

  for (const route of routes) {
    const url = `https://${host}${route}`;
    for (const device of devices) {
      try {
        const data = await fetchOne(url, device, key);
        out.routes.push({
          route,
          device,
          scores: extractScores(data),
          cwv: extractCWV(data),
          opportunities: extractTopAudits(data),
        });
      } catch (err) {
        out.routes.push({
          route,
          device,
          error: err.message,
        });
      }
      // Be a polite citizen — small delay between calls
      await new Promise(r => setTimeout(r, 500));
    }
  }
  return out;
}
