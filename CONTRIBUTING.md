# Contributing to Sentinel

Thank you for considering a contribution. Sentinel is small, opinionated, and built to stay that way.

## What we accept gladly

1. **New sensors** for data sources Sentinel doesn't yet read (Cloudflare Pages telemetry, Search Console RUM, Bing Webmaster, Vercel Speed Insights API, etc.)
2. **New judges** for excellence dimensions Sentinel doesn't yet evaluate
3. **Real bug fixes** with a regression test
4. **Documentation improvements** that clarify the *why*, not just the *what*
5. **Test coverage** for paths that aren't covered yet
6. **Cross-platform fixes** (Windows-specific, macOS-specific issues)

## What we don't accept

1. **Dependency additions** without a strong "why we can't do it with stdlib" case
2. **Linter / formatter wars** — Sentinel uses `node:test` and code style by reading
3. **Build steps** — `.mjs` runtime, no transpile pipeline
4. **AI-slop in code or docs** — same brand-voice rules from `docs/MANIFESTO.md` apply here
5. **Features that violate the principles** in the Manifesto
6. **"Refactors" that move code around without clear benefit**

## How to contribute

### Adding a sensor

1. Create `packages/sensors/<name>.mjs`
2. Export `collect<Name>(opts)` returning JSON-serializable data
3. Always handle missing API keys with `{skipped: true, reason: '…'}` — never throw
4. Add to `packages/sensors/index.mjs` and `SENSORS` registry
5. Add a test file `packages/sensors/<name>.test.mjs`
6. Wire into the CLI scan loop in `packages/cli/bin/sentinel.mjs`
7. If the sensor needs a new env var, add it to `.env.example`

### Adding a judge

1. Create `packages/judges/<id>-judge.md` with the prompt
2. Add to `JUDGES` array in `packages/judges/index.mjs` with its input dimensions
3. Update `docs/EXCELLENCE-RUBRICS.md` with what the judge measures
4. Add a test for any new logic in `runner.mjs`

### Adding a surface

1. New surface = new file. CLI in `packages/cli/`, MCP in `packages/mcp/`, web in consumer repos.
2. **Read the data layer; never write to it.** Surfaces are read-only.
3. Document in `docs/SURFACES.md`.

## Testing

```bash
npm test           # all tests, parallel
node --test packages/sensors/schema.test.mjs   # one file
```

Tests use Node's built-in test runner. No deps.

## Style

- 2-space indent, single quotes, no semicolons would be fine but we use them
- JSDoc on every exported function explaining *why* (not *what*)
- `// FIXME` for known sharp edges
- `// TODO` for planned-but-not-now
- No `// removed because…` comments — git history has that

## Commit messages

Conventional commits, brief:

```
feat(sensors): add cloudflare-pages sensor
fix(judges): cost telemetry off-by-one for cache reads
docs(playbook): clarify SLO budget guidance
test(synthesizers): add sparkline edge cases
```

Never `chore: misc` — be specific.

## Sign-off

By contributing, you agree your changes are MIT-licensed and you have the right to license them.

## Questions

Open an issue. Or — and this is genuinely encouraged — fork and build your own variant. Sentinel is a *pattern* more than a product.
