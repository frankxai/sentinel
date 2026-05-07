/**
 * Schema validator — extracts every JSON-LD block from a route's HTML
 * and validates it as JSON, then surfaces shape (types, required fields).
 *
 * For full Google Rich Results validation, swap in the Rich Results API.
 * For v0.1 we validate JSON validity + shape conformance to known types.
 */

const KNOWN_TYPES = {
  Article: ['headline', 'author', 'datePublished'],
  BlogPosting: ['headline', 'author', 'datePublished'],
  FAQPage: ['mainEntity'],
  Question: ['name', 'acceptedAnswer'],
  BreadcrumbList: ['itemListElement'],
  Review: ['itemReviewed', 'author', 'reviewRating'],
  Quotation: ['text'],
  Person: ['name'],
  Organization: ['name'],
  WebSite: ['name', 'url'],
  WebPage: ['name'],
  CollectionPage: ['name'],
  ItemList: ['itemListElement'],
  SoftwareApplication: ['name', 'applicationCategory'],
  HowTo: ['name', 'step'],
  VideoObject: ['name', 'thumbnailUrl', 'uploadDate'],
};

function flattenGraph(obj, out = []) {
  if (!obj) return out;
  if (Array.isArray(obj)) { obj.forEach(o => flattenGraph(o, out)); return out; }
  out.push(obj);
  if (obj['@graph']) flattenGraph(obj['@graph'], out);
  return out;
}

export function validateJsonLd(scripts) {
  const blocks = [];
  for (const raw of scripts) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      blocks.push({ valid: false, error: `JSON parse: ${err.message}`, raw: raw.slice(0, 200) });
      continue;
    }
    const nodes = flattenGraph(parsed);
    for (const node of nodes) {
      const type = node['@type'];
      const types = Array.isArray(type) ? type : type ? [type] : [];
      for (const t of types) {
        const required = KNOWN_TYPES[t];
        if (!required) {
          blocks.push({ valid: true, type: t, known: false, missing: [] });
          continue;
        }
        const missing = required.filter(field => !(field in node));
        blocks.push({
          valid: missing.length === 0,
          type: t,
          known: true,
          missing,
        });
      }
    }
  }
  return blocks;
}

export async function collectSchema({ host, routes }) {
  const out = { fetchedAt: new Date().toISOString(), host, routes: [] };
  for (const route of routes) {
    const url = `https://${host}${route}`;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SentinelBot/0.2)' },
      });
      const html = await res.text();
      const scripts = [];
      const re = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
      let m;
      while ((m = re.exec(html)) !== null) scripts.push(m[1].trim());
      const blocks = validateJsonLd(scripts);
      out.routes.push({
        route,
        scriptCount: scripts.length,
        blocks,
        allValid: blocks.every(b => b.valid),
      });
    } catch (err) {
      out.routes.push({ route, error: err.message });
    }
    await new Promise(r => setTimeout(r, 200));
  }
  return out;
}
