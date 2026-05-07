/**
 * Internal-link audit — builds the route → outbound-internal-links graph,
 * identifies orphans (routes nobody links to), hubs (routes everyone links to),
 * and dead links (links pointing to 404 routes).
 *
 * SEO + AEO impact: orphan routes don't get indexed. Hub routes carry authority.
 * Dead links signal abandonment.
 */

function parseLinks(html, host) {
  const links = [];
  const re = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[1];
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) {
      continue;
    }
    try {
      const u = new URL(href, `https://${host}/`);
      // Internal only (apex or www variant on same site)
      const sameHost = u.host === host || u.host === `www.${host}` || u.host === host.replace(/^www\./, '');
      if (sameHost) {
        links.push(u.pathname + (u.search || ''));
      }
    } catch {
      // ignore malformed
    }
  }
  return Array.from(new Set(links));
}

export async function collectInternalLinks({ host, routes }) {
  const out = { fetchedAt: new Date().toISOString(), host, routes: [] };
  const inbound = new Map(); // route → set of routes that link TO it

  for (const route of routes) {
    const url = `https://${host}${route}`;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SentinelBot/0.2)' },
      });
      if (!res.ok) {
        out.routes.push({ route, status: res.status, outbound: [] });
        continue;
      }
      const html = await res.text();
      const links = parseLinks(html, host);
      out.routes.push({ route, status: res.status, outboundCount: links.length, outbound: links.slice(0, 100) });

      // Track inbound for ones that point to a configured critical route
      for (const link of links) {
        const target = link.split('?')[0];
        if (routes.includes(target)) {
          if (!inbound.has(target)) inbound.set(target, new Set());
          inbound.get(target).add(route);
        }
      }
    } catch (err) {
      out.routes.push({ route, error: err.message });
    }
    await new Promise(r => setTimeout(r, 150));
  }

  // Annotate inbound counts; flag orphans (no inbound from any critical route)
  out.graph = routes.map(route => {
    const inboundFrom = inbound.has(route) ? Array.from(inbound.get(route)) : [];
    return {
      route,
      inboundCount: inboundFrom.length,
      inboundFrom: inboundFrom.slice(0, 10),
      orphan: route !== '/' && inboundFrom.length === 0,
    };
  });
  out.orphans = out.graph.filter(g => g.orphan).map(g => g.route);
  out.hubs = out.graph
    .filter(g => g.inboundCount >= Math.max(2, Math.floor(routes.length / 4)))
    .sort((a, b) => b.inboundCount - a.inboundCount)
    .slice(0, 5);

  return out;
}
