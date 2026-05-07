/**
 * Minimal Anthropic API client — no SDK dependency.
 *
 * Uses the Messages API directly via fetch. Supports:
 *  - Prompt caching (5-min TTL on system blocks)
 *  - Vercel AI Gateway (when AI_GATEWAY_URL is set)
 *  - Cost telemetry per call
 *
 * Why no SDK? The SDK adds 200KB + a dependency for what amounts to
 * a fetch call + JSON shaping. Sentinel's "free-tier first, fail-soft"
 * discipline means dependency-free where possible.
 *
 * https://docs.anthropic.com/en/api/messages
 */

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

/** Default model — Sonnet 4.6 is the right tier for judges (reasoning quality, cost balance) */
export const DEFAULT_MODEL = 'claude-sonnet-4-6';

/**
 * 2026 Anthropic pricing (per million tokens) — used for cost telemetry.
 * Update when pricing changes. Source: anthropic.com/pricing
 */
export const PRICING = {
  'claude-opus-4-7':       { input: 15.00, output: 75.00, cacheWrite: 18.75, cacheRead: 1.50 },
  'claude-opus-4-6':       { input: 15.00, output: 75.00, cacheWrite: 18.75, cacheRead: 1.50 },
  'claude-sonnet-4-6':     { input:  3.00, output: 15.00, cacheWrite:  3.75, cacheRead: 0.30 },
  'claude-sonnet-4-5':     { input:  3.00, output: 15.00, cacheWrite:  3.75, cacheRead: 0.30 },
  'claude-haiku-4-5-20251001': { input: 0.80, output: 4.00, cacheWrite: 1.00, cacheRead: 0.08 },
};

function priceOf(model) {
  return PRICING[model] ?? PRICING[DEFAULT_MODEL];
}

/**
 * Compute USD cost from a usage object. Cache hits are nearly free
 * (cacheRead at 1/10th input price), which is the whole point of caching.
 */
export function computeCost(model, usage) {
  const p = priceOf(model);
  const i = (usage?.input_tokens ?? 0) * p.input / 1_000_000;
  const o = (usage?.output_tokens ?? 0) * p.output / 1_000_000;
  const cw = (usage?.cache_creation_input_tokens ?? 0) * p.cacheWrite / 1_000_000;
  const cr = (usage?.cache_read_input_tokens ?? 0) * p.cacheRead / 1_000_000;
  return {
    inputUsd: i, outputUsd: o, cacheWriteUsd: cw, cacheReadUsd: cr,
    totalUsd: i + o + cw + cr,
  };
}

/**
 * Call Claude. Returns the parsed message + cost telemetry.
 *
 * @param {Object} opts
 * @param {string} opts.model - Model ID (default Sonnet 4.6)
 * @param {Array} opts.system - System blocks. Items can have cache_control.
 * @param {Array} opts.messages - User/assistant turns.
 * @param {number} opts.maxTokens - Max output tokens (default 4096)
 * @param {string} opts.apiKey - Anthropic API key (falls back to ANTHROPIC_API_KEY)
 * @param {string} opts.gatewayUrl - Optional Vercel AI Gateway base URL
 */
export async function callClaude({
  model = DEFAULT_MODEL,
  system,
  messages,
  maxTokens = 4096,
  apiKey,
  gatewayUrl,
}) {
  const key = apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!key && !gatewayUrl) {
    throw new Error('ANTHROPIC_API_KEY not set (or pass apiKey/gatewayUrl)');
  }

  const url = gatewayUrl ? `${gatewayUrl}/v1/messages` : ANTHROPIC_API_URL;

  const headers = {
    'content-type': 'application/json',
    'anthropic-version': ANTHROPIC_VERSION,
  };
  if (key) headers['x-api-key'] = key;

  const body = {
    model,
    max_tokens: maxTokens,
    system,
    messages,
  };

  const t0 = Date.now();
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const elapsedMs = Date.now() - t0;

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Anthropic ${res.status}: ${text.slice(0, 400)}`);
  }
  const data = await res.json();

  const usage = data.usage ?? {};
  const cost = computeCost(model, usage);

  // Extract text content (judges always emit text; we don't use tool-use here)
  const text = (data.content ?? [])
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n');

  return {
    text,
    model: data.model,
    stopReason: data.stop_reason,
    usage,
    cost,
    elapsedMs,
    raw: data,
  };
}

/**
 * Build a system block with cache_control on the last entry (5-min TTL).
 * Anthropic caches in 1024-token chunks — content under that won't cache.
 *
 * Pattern: pass [judgePrompt, brandStandard] and we cache both.
 */
export function buildCachedSystem(blocks) {
  const arr = blocks.filter(Boolean).map((text, i, all) => {
    const block = { type: 'text', text };
    if (i === all.length - 1) {
      block.cache_control = { type: 'ephemeral' };
    }
    return block;
  });
  return arr;
}
