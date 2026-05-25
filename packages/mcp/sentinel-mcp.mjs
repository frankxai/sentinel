#!/usr/bin/env node
/**
 * Sentinel MCP server — exposes portfolio state as tools any agent can call.
 *
 * Tools:
 *   sentinel.status({ site? })             → current verdict per site
 *   sentinel.findings({ site, since? })    → recent judge findings
 *   sentinel.brief({ date? })              → daily Markdown brief
 *   sentinel.history({ site, dimension, days? }) → time-series query
 *   sentinel.sites()                        → list configured sites
 *
 * Configure in Claude Code's mcp.json:
 *   "sentinel": {
 *     "command": "node",
 *     "args": ["C:/Users/frank/sentinel/packages/mcp/sentinel-mcp.mjs"]
 *   }
 *
 * Spec: https://modelcontextprotocol.io/
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSites } from '../core/sites.mjs';
import {
  readLatestSnapshot, readRecentFindings, BRIEFS_DIR, SNAPSHOTS_DIR, isoDate,
} from '../core/fs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const server = new Server(
  { name: 'sentinel', version: '0.3.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'sentinel_status',
      description: 'Current verdict per site (or one site if specified). Returns latest snapshot summary.',
      inputSchema: {
        type: 'object',
        properties: {
          site: { type: 'string', description: 'Site id (e.g. frankx-ai). Omit for all sites.' },
        },
      },
    },
    {
      name: 'sentinel_findings',
      description: 'Recent judge findings for a site. Use to recall past audit results.',
      inputSchema: {
        type: 'object',
        properties: {
          site: { type: 'string', description: 'Site id' },
          limit: { type: 'number', description: 'Max findings to return (default 50)' },
        },
        required: ['site'],
      },
    },
    {
      name: 'sentinel_brief',
      description: "Read a daily brief Markdown. Default: today's brief.",
      inputSchema: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD (default: today)' },
        },
      },
    },
    {
      name: 'sentinel_history',
      description: 'Time-series query of one dimension for one site over N days.',
      inputSchema: {
        type: 'object',
        properties: {
          site: { type: 'string', description: 'Site id' },
          dimension: {
            type: 'string',
            description: 'Snapshot dimension: cwv, deploys, repo, crawl, schema, freshness',
          },
          days: { type: 'number', description: 'Number of days back (default 7)' },
        },
        required: ['site', 'dimension'],
      },
    },
    {
      name: 'sentinel_sites',
      description: 'List all configured sites with their host, tags, and SLO.',
      inputSchema: { type: 'object', properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;

  try {
    if (name === 'sentinel_status') {
      const sites = await loadSites();
      const targets = args?.site ? sites.filter(s => s.id === args.site) : sites;
      const out = [];
      for (const site of targets) {
        const cwv = await readLatestSnapshot({ siteId: site.id, dimension: 'cwv' });
        const deploys = await readLatestSnapshot({ siteId: site.id, dimension: 'deploys' });
        const crawl = await readLatestSnapshot({ siteId: site.id, dimension: 'crawl' });
        out.push({
          site: site.id,
          name: site.name,
          host: site.host,
          cwv_latest_date: cwv?.date ?? null,
          deploy_state: deploys?.data?.latestProduction?.state ?? null,
          deploy_skipped: deploys?.data?.skipped ?? false,
          crawl_routes_ok: crawl?.data?.routes?.filter(r => r.status === 200).length ?? 0,
          crawl_routes_total: crawl?.data?.routes?.length ?? 0,
        });
      }
      return { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] };
    }

    if (name === 'sentinel_findings') {
      const findings = await readRecentFindings({
        siteId: args.site,
        limit: args.limit ?? 50,
      });
      return { content: [{ type: 'text', text: JSON.stringify(findings, null, 2) }] };
    }

    if (name === 'sentinel_brief') {
      const date = args?.date ?? isoDate();
      const file = path.join(BRIEFS_DIR, `${date}.md`);
      try {
        const md = await fs.readFile(file, 'utf8');
        return { content: [{ type: 'text', text: md }] };
      } catch (e) {
        return {
          content: [{ type: 'text', text: `No brief for ${date}. Run \`sentinel brief\` to generate.` }],
          isError: true,
        };
      }
    }

    if (name === 'sentinel_history') {
      const days = args.days ?? 7;
      const out = [];
      const dates = (await fs.readdir(SNAPSHOTS_DIR).catch(() => [])).sort().reverse();
      for (const date of dates.slice(0, days)) {
        const file = path.join(SNAPSHOTS_DIR, date, args.site, `${args.dimension}.json`);
        try {
          const raw = await fs.readFile(file, 'utf8');
          out.push({ date, data: JSON.parse(raw) });
        } catch { /* missing day */ }
      }
      return { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] };
    }

    if (name === 'sentinel_sites') {
      const sites = await loadSites();
      const summary = sites.map(s => ({
        id: s.id, name: s.name, host: s.host, tags: s.tags, slo: s.slo,
      }));
      return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] };
    }

    return {
      content: [{ type: 'text', text: `Unknown tool: ${name}` }],
      isError: true,
    };
  } catch (err) {
    return {
      content: [{ type: 'text', text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('sentinel-mcp listening on stdio');
