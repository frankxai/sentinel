/**
 * Perplexity AI probe — sends a query to Perplexity, captures the answer + citations.
 *
 * Uses the public Perplexity API (sonar-pro model by default) which returns both
 * the synthesized answer and the array of source URLs cited.
 *
 * Auth: PERPLEXITY_API_KEY. Without it, returns {skipped: true}.
 *
 * https://docs.perplexity.ai/api-reference/chat-completions
 */

const PERPLEXITY_URL = 'https://api.perplexity.ai/chat/completions';

export async function probePerplexity({ query, model = 'sonar-pro', apiKey }) {
  const key = apiKey ?? process.env.PERPLEXITY_API_KEY;
  if (!key) {
    return { engine: 'perplexity', query, skipped: true, reason: 'PERPLEXITY_API_KEY not set' };
  }

  const t0 = Date.now();
  try {
    const res = await fetch(PERPLEXITY_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'Be precise and concise. Cite your sources.' },
          { role: 'user', content: query },
        ],
        temperature: 0.2,
        max_tokens: 512,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { engine: 'perplexity', query, error: `${res.status}: ${text.slice(0, 200)}` };
    }

    const data = await res.json();
    const elapsedMs = Date.now() - t0;
    const answer = data.choices?.[0]?.message?.content ?? '';
    const citations = data.citations ?? data.choices?.[0]?.message?.citations ?? [];

    return {
      engine: 'perplexity',
      query,
      model: data.model,
      answer,
      citations,
      usage: data.usage,
      elapsedMs,
    };
  } catch (err) {
    return { engine: 'perplexity', query, error: err.message };
  }
}
