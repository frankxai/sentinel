/**
 * AI-citation sensor — orchestrates probes across engines for one site's target queries.
 *
 * For each query in site.targetQueries:
 *   1. Probe Perplexity (API, automatic)
 *   2. Read manual probes for AIO/ChatGPT/Claude (if present)
 *   3. Score citation: was site.host cited? At what rank?
 *   4. Score brand mention: is the site's brand named in the answer body?
 *
 * Returns aggregated citation map ready for ai-citation-judge.
 */

import { probePerplexity } from '../probes/perplexity.mjs';
import { ingestManualProbes, emitManualProbeTemplate } from '../probes/manual-probe.mjs';
import { capabilities } from '../core/env.mjs';

const ENGINES = ['perplexity', 'aio', 'chatgpt', 'claude'];

function citationRank(host, citations) {
  if (!citations || citations.length === 0) return null;
  const idx = citations.findIndex(url => {
    try {
      const u = new URL(url);
      return u.host === host || u.host === `www.${host}` || u.host.endsWith(`.${host}`);
    } catch {
      return false;
    }
  });
  return idx >= 0 ? idx + 1 : null;
}

function brandMentioned(host, answer, brandTerms = []) {
  if (!answer) return false;
  const haystack = answer.toLowerCase();
  const candidates = [
    host,
    host.replace(/^www\./, ''),
    host.split('.')[0],
    ...brandTerms.map(t => t.toLowerCase()),
  ];
  return candidates.some(c => haystack.includes(c));
}

export async function collectAiCitation({ host, targetQueries, brandTerms = [], emitTemplates = true }) {
  const caps = capabilities();
  const out = { fetchedAt: new Date().toISOString(), host, queries: [] };

  // Read existing manual probes once
  const manualRecords = await ingestManualProbes();

  for (const query of targetQueries) {
    const queryResult = { query, engines: {} };

    // Perplexity (automatic)
    if (process.env.PERPLEXITY_API_KEY) {
      const probe = await probePerplexity({ query });
      if (!probe.skipped && !probe.error) {
        queryResult.engines.perplexity = {
          cited: citationRank(host, probe.citations) !== null,
          rank: citationRank(host, probe.citations),
          brandMentioned: brandMentioned(host, probe.answer, brandTerms),
          citations: probe.citations,
        };
      } else {
        queryResult.engines.perplexity = { skipped: true, reason: probe.reason ?? probe.error };
      }
    } else {
      queryResult.engines.perplexity = { skipped: true, reason: 'PERPLEXITY_API_KEY not set' };
    }

    // Manual probes for AIO/ChatGPT/Claude
    for (const engine of ['aio', 'chatgpt', 'claude']) {
      const record = manualRecords.find(r => r.engine === engine && r.query === query);
      if (record) {
        queryResult.engines[engine] = {
          cited: citationRank(host, record.citations) !== null,
          rank: citationRank(host, record.citations),
          brandMentioned: record.brandMentioned,
          sentiment: record.sentiment,
          citations: record.citations,
        };
      } else if (emitTemplates) {
        const file = await emitManualProbeTemplate({ query, engine });
        queryResult.engines[engine] = {
          skipped: true,
          reason: 'manual probe pending',
          template: file,
        };
      } else {
        queryResult.engines[engine] = { skipped: true, reason: 'manual probe not yet completed' };
      }
    }

    // Aggregate query verdict
    const cited = ENGINES.filter(e => queryResult.engines[e]?.cited).length;
    const probed = ENGINES.filter(e => queryResult.engines[e] && !queryResult.engines[e].skipped).length;
    queryResult.cited = cited;
    queryResult.probed = probed;
    queryResult.verdict = probed === 0 ? 'no-data'
      : cited === probed ? 'green'
      : cited >= Math.ceil(probed / 2) ? 'yellow'
      : 'red';

    out.queries.push(queryResult);
  }

  // Portfolio aggregate
  const probed = out.queries.filter(q => q.probed > 0);
  const greenQueries = probed.filter(q => q.verdict === 'green').length;
  const totalQueries = probed.length;
  out.summary = {
    totalQueries: out.queries.length,
    probedQueries: totalQueries,
    greenQueries,
    yellowQueries: probed.filter(q => q.verdict === 'yellow').length,
    redQueries: probed.filter(q => q.verdict === 'red').length,
    successRate: totalQueries > 0 ? +(greenQueries / totalQueries).toFixed(2) : 0,
  };

  return out;
}
