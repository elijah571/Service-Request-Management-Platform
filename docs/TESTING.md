# Testing guide

Tests run against a **real PostgreSQL database**, never a mock. The most
important bugs in this system live in queries and access filters, and a mocked
database would pass while the real query leaks data.

## Layers

| Level | What is tested | Tools |
|---|---|---|
| Unit | Transition rules for every role/state; the scoping helper; CORS origin parsing | Vitest (`requests.policy.test.ts`, `corsOrigins.test.ts`) |
| Integration | Every endpoint over HTTP against real PostgreSQL: auth, validation, permissions, transactions, conflicts, multi-origin CORS | Vitest + Supertest |
| Security | Cross-customer isolation; agents limited to assigned requests (incl. after reassignment); admin-route guards; role injection; expired/tampered tokens | Integration suite |
| Category administration | Admin-only writes; inactive filtering; duplicate-name conflicts; inactive category retains existing request links | `categories.test.ts` |
| Session | Cookie flags; refresh rotation; reuse detection; absolute family cap; opaque errors; logout; Origin check; rate limiting | `auth.test.ts`, integration suite |
| Notifications | Emission on new request, assignment and status/note changes; owner-scoped feed; unread filter; mark-read; auth required | `notifications.test.ts` (server), `NotificationBell.test.tsx` (client) |
| Client (SPA) | RTK Query endpoints and cache behaviour, route guards, auth flows, token refresh, forms and components, against an MSW mock backend | Vitest + Testing Library + MSW (`client/src/**/*.test.{ts,tsx}`) |

## Setup

1. Start the databases (creates `srm` and `srm_test`):

   ```bash
   docker compose up -d
   ```

2. The test runner reads `server/.env.test` (already pointed at `srm_test`) and,
   before the suite, applies all migrations to that database automatically
   (`tests/globalSetup.ts`). You do not need to migrate the test database by
   hand.

## Running

```bash
cd server
npm test               # everything
npm run test:unit      # unit tests only
npm run test:integration
npm run test:watch     # watch mode
```

## How the suite is structured

- **Isolation.** Each test file resets all tables in a `beforeEach`
  (`tests/helpers/db.ts` → `TRUNCATE ... RESTART IDENTITY CASCADE`), so tests do
  not depend on order. Integration files run serially (`fileParallelism:
  false`) because they share one database.
- **Cookies.** Because cookies are `Secure`, a Supertest agent over plain HTTP
  will not return them automatically. Tests read `Set-Cookie` and send the
  `Cookie` header back themselves (`tests/helpers/http.ts`).
- **Helpers.** `tests/helpers/auth.ts` creates users of any role and logs in via
  the API; `tests/helpers/requests.ts` submits requests.
- **Speed.** Tests set `BCRYPT_COST=4` in `.env.test` so password hashing does
  not dominate the runtime. Production uses `12`.

## Key cases proven

- Customer A cannot read, list, change or count customer B's requests.
- An agent sees only assigned requests — even when trying to widen with a filter
  — and loses access the moment a request is reassigned.
- Customers and agents get `403` on admin routes; `"role":"ADMIN"` at
  registration is rejected.
- Expired and tampered access tokens are rejected.
- Refresh rotation: an old token is rejected; reuse revokes the whole family;
  logout revokes the session; two concurrent refreshes → at most one succeeds.
- Two concurrent status updates with the same version → exactly one succeeds.
- Two concurrent creates with the same idempotency key → exactly one row.
- A failed event insert rolls back the status/assignment change.
- Inactive categories cannot be used for new requests and remain visible on
  existing request details; only admins can create or deactivate categories.

## Continuous integration

`.github/workflows/ci.yml` audits dependencies, runs the strict type check and
full suite against a PostgreSQL 16 service container, and builds the production
API and client on every push and pull request.
