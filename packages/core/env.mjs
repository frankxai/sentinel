/**
 * Env loader with graceful degradation.
 * Sentinel must run useful even when keys are missing — that's the whole point of "free-tier first".
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './fs.mjs';

let loaded = false;

export async function loadEnv() {
  if (loaded) return process.env;
  loaded = true;

  const envFile = path.join(REPO_ROOT, '.env');
  try {
    const raw = await fs.readFile(envFile, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) process.env[key] = val;
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    // No .env — that's fine, fall back to PSI without key
  }
  return process.env;
}

/** Returns capability flags so sensors can self-skip cleanly */
export function capabilities(env = process.env) {
  return {
    vercel: Boolean(env.VERCEL_TOKEN),
    psi: true, // Free up to 25k/day without key
    psiKeyed: Boolean(env.PSI_API_KEY),
    github: Boolean(env.GITHUB_TOKEN),
    gsc: Boolean(env.GSC_REFRESH_TOKEN),
    anthropic: Boolean(env.ANTHROPIC_API_KEY),
    sis: Boolean(env.SIS_ROOT),
    slack: Boolean(env.SLACK_ALERT_WEBHOOK),
    email: Boolean(env.RESEND_API_KEY),
  };
}
