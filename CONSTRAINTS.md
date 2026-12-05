# Constraints

Last reviewed: 2026-12-05 by @user
Environment: Railway Hobby Plan ($5/mo, $7–$8 hard cap, Singapore) & MongoDB Atlas M0 (Free Tier)

## Floor (always enforced, blocks on violation)

- No new suppression comments: `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, `biome-ignore`
- No unimplemented stubs: `throw new Error("Not implemented")`, empty `catch {}`, or raw `TODO` placeholders in shipped code
- No skipped or deleted tests without tracked justification
- No hardcoded secrets, connection strings, or cron keys in source code (must read from `process.env`)
- This file does not get weakened to make a change pass

## Enforced with numbers

| Dimension | Rule | Checked by | Runs at |
|-----------|------|-----------|---------|
| Floor integrity | Zero floor violations (`< 5s`) | `node scripts/floor-guard.mjs` | every edit |
| Code quality | Zero lint errors (`≤ 90s` budget) | `npm.cmd run lint` | task end |
| MongoDB Atlas connections | Singleton connection, `maxPoolSize` ≤ 10, `maxIdleTimeMS` ≥ 60000, `bufferCommands` = false | `@/lib/db.js` check | review |
| Mongoose read optimization | 100% read-only queries must use `.lean()` and pagination `limit` ≤ 100 | static check | task end |
| Railway CPU/cost discipline | Zero new `setInterval` or `refetchInterval` polling loops in UI components | static check | review |

> **Enforcement Policy:** Block immediately on the Floor (`floor-guard.mjs`), ESLint, and Railway/Atlas M0 rules. Warn on `npm audit` high/critical findings during the 2-week transition (until 2026-12-19), then hard-block. Task-end check budget is ≤ 90 seconds.

## Measured, not yet enforced (Ratchets)

| Metric | Today (2026-12-05) | Direction | Checked by |
|--------|--------------------|-----------|------------|
| Dependency vulnerabilities (high/critical) | 10 high, 1 critical | must not grow (warn until 2026-12-19, then block) | `npm.cmd audit --audit-level=high` |
| Middleware matcher coverage | Explicit asset exclusion | must not fall | `middleware.js` review |
| Route handler response time (p95) | ≤ 1500 ms | must not grow | runtime monitoring |

## Exceptions

| ID | Rule | Path | Reason | Owner | Expires |
|----|------|------|--------|-------|---------|
