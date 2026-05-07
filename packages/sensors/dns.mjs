/**
 * DNS health sensor.
 *
 * Resolves A/AAAA/CNAME/MX/TXT/CAA records and measures resolution time.
 * Surfaces:
 *   - Apex resolves (or not — common misconfig with Vercel domains)
 *   - WWW vs apex consistency
 *   - MX records (does email work?)
 *   - CAA records (cert issuance restrictions)
 *   - TXT records (SPF, DMARC, verification tokens)
 */

import { promises as dns } from 'node:dns';

async function safeResolve(host, type) {
  try {
    const t0 = Date.now();
    const records = await dns.resolve(host, type);
    return { records, resolveMs: Date.now() - t0 };
  } catch (err) {
    return { error: err.code ?? err.message };
  }
}

export async function collectDns({ host }) {
  const out = { fetchedAt: new Date().toISOString(), host };

  const [a, aaaa, cname, mx, txt, caa] = await Promise.all([
    safeResolve(host, 'A'),
    safeResolve(host, 'AAAA'),
    safeResolve(host, 'CNAME'),
    safeResolve(host, 'MX'),
    safeResolve(host, 'TXT'),
    safeResolve(host, 'CAA'),
  ]);

  out.A = a;
  out.AAAA = aaaa;
  out.CNAME = cname;
  out.MX = mx;
  out.TXT = txt;
  out.CAA = caa;

  // www variant if applicable
  if (!host.startsWith('www.')) {
    const www = `www.${host}`;
    const [wwwA, wwwCname] = await Promise.all([
      safeResolve(www, 'A'),
      safeResolve(www, 'CNAME'),
    ]);
    out.www = { host: www, A: wwwA, CNAME: wwwCname };
  }

  // Surface useful TXT signals
  const txtFlat = (txt.records ?? []).flat();
  out.signals = {
    spf: txtFlat.find(t => typeof t === 'string' && t.startsWith('v=spf1')) ?? null,
    dmarc: null, // would require resolve(_dmarc.host)
    verifications: txtFlat.filter(t => typeof t === 'string' && /(google|fb|stripe)-site-verification/i.test(t)),
  };

  // _dmarc subdomain
  const dmarc = await safeResolve(`_dmarc.${host}`, 'TXT');
  if (dmarc.records) {
    out.signals.dmarc = dmarc.records.flat().find(t => typeof t === 'string' && t.startsWith('v=DMARC1')) ?? null;
  }

  // Verdict — apex resolves OR www variant resolves (common Vercel pattern)
  const apexHasA = (a.records?.length ?? 0) > 0;
  const apexHasCname = (cname.records?.length ?? 0) > 0;
  const wwwHasA = (out.www?.A?.records?.length ?? 0) > 0;
  const wwwHasCname = (out.www?.CNAME?.records?.length ?? 0) > 0;
  const apexResolves = apexHasA || apexHasCname;
  const wwwResolves = wwwHasA || wwwHasCname;

  // Detect resolver-level failures (not site failures): ECONNREFUSED, EAI_AGAIN, ETIMEOUT, EDESTRUCTION
  // mean the local DNS resolver couldn't query, not that the records don't exist.
  const resolverErrors = new Set(['ECONNREFUSED', 'EAI_AGAIN', 'ETIMEOUT', 'EDESTRUCTION', 'ESERVFAIL']);
  const isResolverIssue = (q) => q?.error && resolverErrors.has(q.error);
  const allResolverFailed =
    isResolverIssue(a) && isResolverIssue(cname) &&
    (!out.www || (isResolverIssue(out.www.A) && isResolverIssue(out.www.CNAME)));

  if (allResolverFailed) {
    // Cross-check: can we reach the site over HTTP? If yes, DNS does work via OS resolver,
    // but our node:dns wasn't able to query (firewall, VPN, corporate DNS).
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(`https://${host}/robots.txt`, { method: 'HEAD', signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok || res.status < 500) {
        out.verdict = 'unknown';
        out.notes = ['DNS query failed (resolver issue), but site is HTTP-reachable — treating as healthy'];
        return out;
      }
    } catch { /* fall through */ }
    out.verdict = 'unknown';
    out.notes = ['DNS resolver unavailable — verdict skipped'];
    return out;
  }

  if (apexResolves && wwwResolves) out.verdict = 'green';
  else if (apexResolves || wwwResolves) out.verdict = 'green';  // either works for production
  else out.verdict = 'red';

  out.notes = [];
  if (!apexResolves && wwwResolves) out.notes.push('Apex doesn\'t resolve — www-only setup (typical Vercel)');
  if (apexResolves && !wwwResolves && out.www) out.notes.push('www subdomain doesn\'t resolve — verify if needed');

  return out;
}
