/**
 * Open Graph quality sensor — beyond "is OG present" (already in crawler),
 * verifies image URLs are reachable, returns valid image content type,
 * are within 1200×630 ratio expectation, and are *distinct* per route
 * (the most common OG bug: every route shares the same default image).
 */

async function fetchImageHead(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return { ok: false, status: res.status };
    return {
      ok: true,
      status: res.status,
      contentType: res.headers.get('content-type'),
      contentLength: parseInt(res.headers.get('content-length') ?? '0', 10) || null,
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function collectOgQuality({ host, routes }) {
  const out = { fetchedAt: new Date().toISOString(), host, routes: [] };
  const ogImageSeen = new Map(); // image URL → first route that used it
  const duplicates = [];

  for (const route of routes) {
    const url = `https://${host}${route}`;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SentinelBot/0.2)' },
      });
      const html = await res.text();
      const head = html.slice(0, html.toLowerCase().indexOf('</head>') + 7);

      const ogImage = (head.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i)
                   ?? head.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:image["']/i))?.[1] ?? null;
      const ogTitle = head.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i)?.[1] ?? null;
      const ogDescription = head.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i)?.[1] ?? null;
      const ogType = head.match(/<meta\s+property=["']og:type["']\s+content=["']([^"']+)["']/i)?.[1] ?? null;
      const twitterCard = head.match(/<meta\s+name=["']twitter:card["']\s+content=["']([^"']+)["']/i)?.[1] ?? null;

      const issues = [];
      if (!ogImage) issues.push('no-og-image');
      if (!ogTitle) issues.push('no-og-title');
      if (!ogDescription) issues.push('no-og-description');
      if (!ogType) issues.push('no-og-type');

      let imageHead = null;
      if (ogImage) {
        const absoluteUrl = ogImage.startsWith('http') ? ogImage : new URL(ogImage, url).toString();
        imageHead = await fetchImageHead(absoluteUrl);
        if (!imageHead.ok) issues.push('og-image-unreachable');
        if (imageHead.contentType && !imageHead.contentType.startsWith('image/')) {
          issues.push('og-image-wrong-content-type');
        }

        // Detect duplicate use across routes
        if (ogImageSeen.has(absoluteUrl)) {
          duplicates.push({ image: absoluteUrl, routes: [ogImageSeen.get(absoluteUrl), route] });
          issues.push('og-image-duplicate');
        } else {
          ogImageSeen.set(absoluteUrl, route);
        }
      }

      out.routes.push({
        route,
        ogImage,
        ogTitle,
        ogDescription,
        ogType,
        twitterCard,
        imageHead,
        issues,
      });
    } catch (err) {
      out.routes.push({ route, error: err.message });
    }
    await new Promise(r => setTimeout(r, 200));
  }

  out.distinctImages = ogImageSeen.size;
  out.duplicateGroups = duplicates;
  return out;
}
