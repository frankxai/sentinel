#!/usr/bin/env node
/**
 * Sync Sentinel data into FrankX (or any consumer site) for deploy.
 *
 * Sentinel writes snapshots/briefs to its own repo. FrankX's /ops/sites
 * page reads them. To deploy without a network dependency, we copy the
 * read-only data into FrankX before deploy.
 *
 * Usage:
 *   node scripts/sync-from-sentinel.mjs [--target /path/to/consumer-repo]
 *
 * Default target: ../FrankX (sibling repo)
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const targetIdx = args.indexOf('--target');
const target = targetIdx >= 0
  ? args[targetIdx + 1]
  : path.resolve(REPO_ROOT, '..', 'FrankX');

const SOURCES = [
  'sites/sites.json',
  'data/snapshots',
  'data/briefs',
];

const TARGET_PREFIX = 'data/observability/sentinel';

async function copyRecursive(src, dst) {
  const stat = await fs.stat(src).catch(() => null);
  if (!stat) return { copied: 0, skipped: 1 };
  if (stat.isFile()) {
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await fs.copyFile(src, dst);
    return { copied: 1, skipped: 0 };
  }
  if (stat.isDirectory()) {
    await fs.mkdir(dst, { recursive: true });
    const entries = await fs.readdir(src);
    let copied = 0, skipped = 0;
    for (const entry of entries) {
      const r = await copyRecursive(path.join(src, entry), path.join(dst, entry));
      copied += r.copied;
      skipped += r.skipped;
    }
    return { copied, skipped };
  }
  return { copied: 0, skipped: 1 };
}

async function main() {
  console.log(`Sentinel → ${target}`);
  await fs.access(target).catch(() => {
    console.error(`Target not found: ${target}`);
    process.exit(1);
  });

  let totalCopied = 0;
  for (const src of SOURCES) {
    const srcPath = path.join(REPO_ROOT, src);
    const dstPath = path.join(target, TARGET_PREFIX, src);
    const result = await copyRecursive(srcPath, dstPath);
    totalCopied += result.copied;
    console.log(`  ${src.padEnd(20)} → ${result.copied} files`);
  }

  console.log(`\n✓ Synced ${totalCopied} files into ${path.join(target, TARGET_PREFIX)}`);
  console.log(`Next: build & deploy ${target}`);
}

await main();
