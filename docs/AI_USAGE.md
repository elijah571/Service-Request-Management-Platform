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

## Phase 3 — Auth (generated, reviewed)
- JWT access tokens (HS256, `sub` only), httpOnly SameSite=Strict cookies,
  refresh-token rotation with reuse detection (atomic gate on `revokedAt`).
- authenticate/authorize/validate middleware; per-IP auth rate limiter.
- 20 integration tests (rotation, reuse, concurrent refresh, Origin, flags).

## Phase 4 — Users (generated, reviewed)
- Admin-only staff list + agent creation; shared field validators.

## Phase 5 — Requests (generated, reviewed)
- Pure policy (transition table + `scopeFor`) with a full matrix unit test.
- Idempotent create, scoped list/search/filter/sort/paginate, detail+timeline,
  atomic status and assignment updates each with their timeline event in one tx.
- 29 integration tests incl. cross-customer isolation and concurrency.

## Phase 6 — Dashboard (generated, reviewed)
- One scoped `groupBy` for the counts; admin-only unassigned figure.

## Phase 7 — Hardening & docs (generated, reviewed)
- OpenAPI 3 document (Swagger UI at `/api/docs`), README, TESTING.md,
  `render.yaml`, `vercel.json`.

## Phase 8 — Frontend (generated, reviewed)
- Vite + React 19 + TS SPA, Tailwind v4, React Router, TanStack Query.
- API client calls `/api` same-origin; on 401 it refreshes once, single-flight
  within the tab and across tabs via the Web Locks API, then retries.
- Pages per role (login/register, dashboard, requests list, new request,
  request detail with timeline + actions, admin team page); route guards.
- Vite dev server proxies `/api` to the API (same shape as the Vercel rewrite).
- Smoke-tested end to end through the proxy (register → me → create request).

## Decisions worth a human double-check
- `bcryptjs` is used instead of native `bcrypt` to avoid node-gyp build failures
  in CI. Same algorithm and cost factor; swap back if a native build is wanted.
- Module format is CommonJS; the Prisma client is generated with `moduleFormat =
  "cjs"` into `src/generated/prisma`.
