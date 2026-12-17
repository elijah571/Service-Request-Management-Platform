# AI usage notes

Short, factual notes on what was generated with AI assistance (Claude) during
development, for the author to review and complete.

## Tooling / verification
- Current Prisma 7 and Express 5 docs were checked before coding (Prisma 7 needs
  a `prisma.config.ts`, a driver adapter, the `prisma-client` generator, and an
  explicit `prisma generate`). These differ from older memory, so they were
  verified against the official docs rather than assumed.

## Phase 1 — Foundation (generated, reviewed)
- `docker-compose.yml` + `docker/init` test-db bootstrap (host port 5544 chosen
  to avoid a host Postgres already on 5432).
- `tsconfig*.json`, `vitest.config.ts`, env validation (`src/config/env.ts`).
- Logger with redaction (`src/lib/logger.ts`), `AppError`, central error handler.
- Health/readiness, Express app pipeline, graceful shutdown.
- CI workflow (`.github/workflows/ci.yml`) with a Postgres service.

## Phase 2 — Data (generated, reviewed)
- Prisma schema, initial migration; trigram indexes + event check constraints
  hand-written in migration SQL. Idempotent admin seed.

## Decisions worth a human double-check
- `bcryptjs` is used instead of native `bcrypt` to avoid node-gyp build failures
  in CI. Same algorithm and cost factor; swap back if a native build is wanted.
- Module format is CommonJS; the Prisma client is generated with `moduleFormat =
  "cjs"` into `src/generated/prisma`.
