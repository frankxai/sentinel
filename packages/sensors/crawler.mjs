/**
 * Lightweight crawler — checks critical routes for 200/3xx/4xx/5xx,
 * extracts <title>, meta description, canonical, hreflang, JSON-LD presence,
 * Open Graph completeness.
 *
 * No external deps — uses fetch + a tiny HTML head parser.
 *
 * Returns shape:
 *   {
 *     fetchedAt: ISO,
 *     routes: [ {
 *       route, status, finalUrl, redirectChain,
 *       title, description, canonical, hreflang: [{lang, href}],
 *       hasJsonLd, jsonLdTypes: [string],
 *       og: {title, description, image, type},
 *       contentLength, ttfbMs
 *     }]
 *   }
 */

async function fetchRoute(url, { redirect = 'follow' } = {}) {
  const t0 = Date.now();
  const res = await fetch(url, {
    redirect,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; SentinelBot/0.2; +https://github.com/frankxai/sentinel)',
      Accept: 'text/html,application/xhtml+xml',
    },
  });
  const ttfbMs = Date.now() - t0;
  const text = await res.text();
  return { res, text, ttfbMs };
}

function extractHead(html) {
  const headMatch = html.match(/<head[\s\S]*?<\/head>/i);
  return headMatch ? headMatch[0] : html.slice(0, 30000);
}

function pickAttr(tag, attr) {
  const re = new RegExp(`${attr}\\s*=\\s*["']([^"']*)["']`, 'i');
  const m = tag.match(re);
  return m ? m[1] : null;
}

function findAll(html, tagPattern) {
  const re = new RegExp(tagPattern, 'gi');
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) out.push(m[0]);
  return out;
}

function parseHead(html) {
  const head = extractHead(html);
  const titleMatch = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : null;

  const metas = findAll(head, '<meta\\s+[^>]+>');
  const findMeta = (key, attr = 'name') => {
    const m = metas.find(t => pickAttr(t, attr)?.toLowerCase() === key.toLowerCase());
    return m ? pickAttr(m, 'content') : null;
  };
  const description = findMeta('description');

  const canonical = (() => {
    const linkTags = findAll(head, '<link\\s+[^>]+>');
    const c = linkTags.find(t => pickAttr(t, 'rel')?.toLowerCase() === 'canonical');
    return c ? pickAttr(c, 'href') : null;
  })();

  const hreflang = (() => {
    const linkTags = findAll(head, '<link\\s+[^>]+>');
    return linkTags
      .filter(t => pickAttr(t, 'rel')?.toLowerCase() === 'alternate' && pickAttr(t, 'hreflang'))
      .map(t => ({ lang: pickAttr(t, 'hreflang'), href: pickAttr(t, 'href') }));
  })();

  const jsonLdScripts = findAll(html, '<script[^>]*application/ld\\+json[^>]*>[\\s\\S]*?</script>');
  const jsonLdTypes = [];
  for (const script of jsonLdScripts) {
    const inner = script.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '').trim();
    try {
      const parsed = JSON.parse(inner);
      const collect = (obj) => {
        if (!obj) return;
        if (Array.isArray(obj)) { obj.forEach(collect); return; }
        if (obj['@type']) {
          const t = obj['@type'];
          (Array.isArray(t) ? t : [t]).forEach(x => jsonLdTypes.push(x));
        }
        if (obj['@graph']) collect(obj['@graph']);
      };
      collect(parsed);
    } catch {
      /* invalid — schema-judge will catch */
    }
  }

  const og = {
    title: findMeta('og:title', 'property'),
    description: findMeta('og:description', 'property'),
    image: findMeta('og:image', 'property'),
    type: findMeta('og:type', 'property'),
  };

  return {
    title,
    description,
    canonical,
    hreflang,
    hasJsonLd: jsonLdScripts.length > 0,
    jsonLdScriptCount: jsonLdScripts.length,
    jsonLdTypes,
    jsonLdValid: jsonLdScripts.every(s => {
      const inner = s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '').trim();
      try { JSON.parse(inner); return true; } catch { return false; }
    }),
    og,
  };
}

export async function collectCrawl({ host, routes }) {
  const out = { fetchedAt: new Date().toISOString(), host, routes: [] };
  for (const route of routes) {
    const url = `https://${host}${route}`;
    try {
      const { res, text, ttfbMs } = await fetchRoute(url);
      const parsed = parseHead(text);
      out.routes.push({
        route,
        status: res.status,
        finalUrl: res.url,
        redirected: res.redirected,
        ttfbMs,
        contentLength: text.length,
        ...parsed,
      });
    } catch (err) {
      out.routes.push({ route, error: err.message });
    }
    await new Promise(r => setTimeout(r, 250));
  }
  return out;
}
