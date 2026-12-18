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
  `render.yaml`, `client/vercel.json`.

## Phase 8 — Frontend (generated, reviewed)
- Vite + React 19 + TS SPA, Tailwind v4, React Router, TanStack Query.
- API client calls `/api` same-origin; on 401 it refreshes once, single-flight
  within the tab and across tabs via the Web Locks API, then retries.
- Pages per role (login/register, dashboard, requests list, new request,
  request detail with timeline + actions, admin team page); route guards.
- Vite dev server proxies `/api` to the API (same shape as the Vercel rewrite).
- Smoke-tested end to end through the proxy (register → me → create request).

## Phase 8 — Frontend rebuild to UI/UX spec (generated, reviewed)
- Rebuilt `client/` to the SRM UI/UX design spec: Tailwind v4 `@theme` tokens,
  IBM Plex fonts, Radix primitives, React Router v7 (`createBrowserRouter`),
  TanStack Query, react-hook-form + zod, lucide icons, MSW mock backend.
- Design system components (Button, fields, StatusPill, PrioritySignal,
  JourneyRail, ActivityFeed, LedgerStrip, StatusBars, FilterChip, Modal, Toast…).
- Full auth flow incl. email verification, password reset, set-password,
  account settings and delete — these endpoints are NOT in the backend yet;
  the client is built to the frontend prompt's §9 contract and runs fully
  against MSW mocks. See "Backend/frontend contract gap" below.
- Single-flight refresh (Web Locks) with retry; role-scoped navigation; URL-
  synced list filters; journey rail + "what happens next" computed in-browser.
- 30 Vitest/RTL tests (journey, transitions, nextStep, code input, refresh
  single-flight, report validation + idempotency reuse, delete-409 parser,
  RoleGuard). `npm run build` and `npm test` pass.

## Phase 9 — Backend extended to the frontend contract (generated, reviewed)
The contract gap is now closed. The backend implements the full auth/account
surface the SPA uses, so the frontend can run against the real API (set
`VITE_USE_MOCKS=false`), not just MSW:
- New endpoints: `POST /auth/email/verify`, `/auth/email/resend`,
  `/auth/password/forgot`, `/auth/password/verify-code`, `/auth/password/reset`,
  `PATCH /auth/password`, `DELETE /auth/account`.
- Register now emails a 6-digit code and returns `{ email, verificationRequired }`
  (no session); login returns `403 EMAIL_NOT_VERIFIED` until verified.
- New fields: `user.emailVerified`, `user.mustChangePassword`,
  `request.latestNote`, `staff.pendingCount`.
- Email via nodemailer (SMTP_HOST/SMTP_PORT/EMAIL_USER/EMAIL_PASS). When SMTP is
  unset, codes go to an in-memory outbox (dev/CI/tests) so flows work offline.
- Migration adds `email_verified`/`must_change_password`/`deleted_at`,
  `verification_codes`, and `service_requests.latest_note`; existing users are
  backfilled as verified. Codes and reset tokens are stored hashed with expiry
  and attempt limits; reset tokens are single-use.
- Server suite expanded to 82 tests (email verify, reset, change password,
  delete-account 409/403, pendingCount).

## Phase 10 — Notifications & token hardening (generated, reviewed)
- Added an in-app notifications feature: `notifications` table + enum (forward-only
  migration), a user-scoped `modules/notifications` (feed, unread count, mark-read),
  and event emitters wired into the request module for new-request, assignment and
  status/note changes. Emission is fire-and-forget (after commit, never throws into
  the request path). See `ADR-004`.
- Client: a notification bell with an unread badge that polls the count, a popover
  feed, and a full notifications page; MSW mocks and tests added.
- Hardened refresh-token rotation: keyed HMAC-SHA256 token hashing (was plain
  SHA-256), an absolute family lifetime cap (`REFRESH_TOKEN_ABSOLUTE_TTL_DAYS`), and
  opaque `401`s on every refresh failure so token state cannot be probed.
- Verification: server and client typecheck, build and full test suites pass
  (server 97, client 32); the Postman collection runs green end-to-end via newman,
  plus a live notification smoke test. Docs (README, ARCHITECTURE, ERD, traceability,
  TESTING, DEPLOYMENT) updated to match.
- Note: a GIN trigram index on `service_requests` is raw SQL in the init migration;
  `prisma migrate dev` reports it as drift, so generated migrations are hand-edited to
  drop the spurious `DROP INDEX` lines.

## Phase 11 — Client API state (reviewed)
- Migrated client API queries and mutations to Redux Toolkit Query hooks,
  including authentication/account flows, request workflows, dashboards,
  categories, team management, and notifications.
- Added tag-based cache invalidation and a per-test Redux store, removed the
  React Query dependency, and updated the architecture notes. See `ADR-005`.

## Phase 12 — Email, error handling & deployment (reviewed)
- Branded HTML email templates for verification and password-reset codes (with a
  plain-text fallback); SMTP is verified at startup so a misconfiguration is
  logged immediately, with a specific warning when `EMAIL_FROM` does not match the
  authenticated account (the common Gmail rejection cause).
- Structured API error handling on the client (`ApiError`, `ApiErrorPayload`,
  `serializeApiError`) so RTK Query stores normalised, serialisable errors.
- Multi-origin CORS (`CORS_ORIGIN` accepts a comma-separated allowlist) with unit
  and integration coverage.
- Production bootstrap: `seed:admin` creates only the configured administrator
  (12+ char password, never overwrites an existing account); the demo dataset is
  blocked in production unless `SEED_ALLOW_DEMO=true` is set.
- Deployment: SPA on Vercel with a single `client/vercel.json` (static `/api/*`
  rewrite to the Render API + security headers), API on Render, managed PostgreSQL
  on Neon. See `DEPLOYMENT.md`.
- Verification throughout: server/client typecheck + build + full test suites,
  the Postman collection run end-to-end via newman, and live smoke tests against
  the deployed API (health/ready, CORS origin acceptance, auth, notifications).

## Decisions worth a human double-check
- `bcryptjs` is used instead of native `bcrypt` to avoid node-gyp build failures
  in CI. Same algorithm and cost factor; swap back if a native build is wanted.
- Module format is CommonJS; the Prisma client is generated with `moduleFormat =
  "cjs"` into `src/generated/prisma`.

## Additional course-alignment work (Codex, 17 December 2026)
- Reviewed the attached course against the existing Express/TypeScript project;
  no framework replacement was made.
- Completed the in-progress category lookup change across migration, seed,
  Express routes, OpenAPI, and the React form/admin controls so existing enum
  values are preserved and future categories do not require a schema change.
- Added the course traceability matrix, ERD, Postman collection, engineering
  challenge responses and decision records.
- Corrected Prisma relation formatting and category duplicate-name error
  handling after production builds exposed them.
- Verification in this pass: client and server production builds completed.
  The client emits a large-chunk advisory. Automated tests were not run during
  this pass; see `TESTING.md` for the current commands and coverage.
