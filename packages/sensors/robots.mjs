/**
 * Robots.txt sensor — fetches robots.txt, parses User-agent rules,
 * surfaces AI-crawler directives (the new May-2026 concern).
 *
 * Modern AI crawlers to track:
 *   - GPTBot          (OpenAI ChatGPT search + training)
 *   - ChatGPT-User    (OpenAI runtime browsing)
 *   - ClaudeBot       (Anthropic training)
 *   - Claude-Web      (Anthropic runtime)
 *   - PerplexityBot   (Perplexity)
 *   - Google-Extended (Google Bard/Gemini training)
 *   - CCBot           (Common Crawl — training data for many)
 *   - anthropic-ai    (legacy Anthropic)
 *   - cohere-ai       (Cohere)
 *
 * If a creator wants AI engines to cite them, these must be Allow:.
 * If they want to block training, Disallow: them.
 * Sentinel reports the state and lets the user decide.
 */

const KNOWN_AI_BOTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'CCBot',
  'cohere-ai',
  'Applebot-Extended',
  'Bytespider',
  'Diffbot',
  'FacebookBot',
  'meta-externalagent',
];

function parseRobots(text) {
  const lines = text.split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
  const groups = [];
  let current = null;
  for (const line of lines) {
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!current || current.directives.length > 0) {
        current = { agents: [], directives: [] };
        groups.push(current);
      }
      current.agents.push(val);
    } else if (current) {
      current.directives.push({ directive: key, value: val });
    } else {
      // pre-group directive (sitemap is common)
      groups.push({ agents: ['*'], directives: [{ directive: key, value: val }] });
    }
  }
  return groups;
}

function checkBot(botName, groups) {
  // Find the most-specific group: exact match wins over '*'
  const exact = groups.find(g => g.agents.some(a => a.toLowerCase() === botName.toLowerCase()));
  const wildcard = groups.find(g => g.agents.includes('*'));
  const group = exact ?? wildcard;
  if (!group) return { state: 'no-rule' };

  const disallows = group.directives.filter(d => d.directive === 'disallow').map(d => d.value);
  const allows = group.directives.filter(d => d.directive === 'allow').map(d => d.value);

  if (disallows.includes('/')) return { state: 'blocked', via: exact ? 'exact' : 'wildcard' };
  if (disallows.length > 0) return { state: 'partial', disallows, via: exact ? 'exact' : 'wildcard' };
  return { state: 'allowed', allows, via: exact ? 'exact' : 'wildcard' };
}

export async function collectRobots({ host }) {
  const url = `https://${host}/robots.txt`;
  const out = { fetchedAt: new Date().toISOString(), host, url };

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SentinelBot/0.2)' },
    });
    if (!res.ok) {
      return { ...out, missing: true, status: res.status };
    }
    const text = await res.text();
    out.length = text.length;
    const groups = parseRobots(text);
    out.groupCount = groups.length;

    // Sitemap declarations
    out.sitemapDeclarations = groups
      .flatMap(g => g.directives)
      .filter(d => d.directive === 'sitemap')
      .map(d => d.value);

    // AI bot states
    out.aiBots = {};
    for (const bot of KNOWN_AI_BOTS) {
      out.aiBots[bot] = checkBot(bot, groups);
    }

    // Aggregate
    const states = Object.values(out.aiBots).map(b => b.state);
    out.summary = {
      blocked: states.filter(s => s === 'blocked').length,
      partial: states.filter(s => s === 'partial').length,
      allowed: states.filter(s => s === 'allowed').length,
      noRule: states.filter(s => s === 'no-rule').length,
    };

    return out;
  } catch (err) {
    return { ...out, error: err.message };
  }
}
