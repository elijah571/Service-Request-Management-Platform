# Service Request Management Platform

Customers submit service requests; admins assign them to agents; agents work them
through a defined lifecycle to resolution. Every change is recorded in an
append-only timeline, and the people involved get in-app notifications (a bell
with an unread badge) as requests are created, assigned and progressed.

This repository is a **modular monolith**: one Express 5 + TypeScript API, one
PostgreSQL database, and (from Phase 8) one React SPA. The full design,
including the security and scalability reasoning, is in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

The course submission artifacts are linked here for review:
[`ERD`](docs/ERD.md), [`engineering challenges`](docs/ENGINEERING_CHALLENGES.md),
[`requirements traceability`](docs/REQUIREMENTS_TRACEABILITY.md),
[`API collection`](docs/Service-Request-Platform.postman_collection.json),
[`architecture decisions`](docs/decisions/), [`deployment runbook`](docs/DEPLOYMENT.md), [`testing guide`](docs/TESTING.md),
and [`AI usage disclosure`](docs/AI_USAGE.md).

- **Backend:** Node 22+, Express 5, TypeScript (strict), PostgreSQL 16, Prisma 7,
  Zod, bcryptjs, JWT (HS256) in httpOnly cookies with rotating refresh tokens,
  Redis, nodemailer (SMTP), pino, Helmet, Vitest + Supertest, OpenAPI/Swagger.
- **Frontend:** React 19, TypeScript, Vite, **Redux Toolkit + RTK Query**,
  React Router 7, Tailwind CSS v4, react-hook-form + Zod, Vitest + Testing
  Library + MSW.
- **Features:** email + password auth with email verification and password reset
  (emailed 6-digit codes, branded HTML emails), three roles (Customer, Agent,
  Admin), full service-request lifecycle with an append-only timeline, assignment,
  optimistic-concurrency updates, idempotent submission, role-scoped dashboards,
  search / filter / sort / pagination, managed categories, and in-app
  notifications (bell + unread badge and a notifications page).
- **API docs:** Swagger UI at `/api/docs`, raw spec at `/api/openapi.json`,
  Postman collection in [`docs/`](docs/Service-Request-Platform.postman_collection.json).

## Prerequisites

- Node.js 22 or newer
- Docker + Docker Compose (for local PostgreSQL)

## Quick start

```bash
# One-command full stack: PostgreSQL, API, demo seed and React SPA
docker compose up --build
```

Open <http://localhost:5173>. The API and interactive docs are available at
<http://localhost:4000/api/docs>. See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
for Compose behavior, hosted deployment, release checks, backup planning and
operational limits.

For running the API directly from Node during development:

```bash
# Start PostgreSQL (dev + test databases) on host port 5544
docker compose up -d db

# 2. Configure and install the API
cd server
cp .env.example .env            # the defaults match docker-compose.yml
npm install

# 3. Create the schema and seed data
npm run migrate:deploy          # apply migrations
npm run prisma:generate         # generate the Prisma client
npm run seed                    # demo users + categories + sample requests + admin
# (for a production-style setup, use `npm run seed:admin` to seed only the admin)

# 4. Run the API (http://localhost:4000)
npm run dev
```

Check it is up:

```bash
curl localhost:4000/api/health   # {"data":{"status":"ok"}}
curl localhost:4000/api/ready    # {"data":{"status":"ready"}}
```

Open the interactive docs at <http://localhost:4000/api/docs>.

> The default admin is `admin@koonage.test` / `ChangeMe_Admin123` (from
> `.env.example`). Change these before any real deployment.

The demo seed also creates `tunde@srm-demo.local` (admin),
`aisha@srm-demo.local` (agent), and `ngozi@okaforpharmacy.ng` (customer), all
with `SRM-Demo-2026!`. Demo accounts are local review fixtures; never expose
them on a public deployment.

## Environment variables

All variables are validated at startup; the API refuses to start if any are
missing or invalid. See [`server/.env.example`](server/.env.example).

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `DIRECT_URL` | Optional schema-owner URL for migrations; keep separate from the runtime database role in production |
| `REDIS_URL` | Redis cache and shared rate-limit store; required as `rediss://` in production |
| `JWT_SECRET` | Access-token signing key (≥ 32 chars) |
| `ACCESS_TOKEN_TTL` | Access-token lifetime (default `15m`) |
| `REFRESH_TOKEN_TTL_DAYS` | Sliding refresh-token lifetime in days (default `7`) |
| `REFRESH_TOKEN_ABSOLUTE_TTL_DAYS` | Hard family lifetime, sign-in to forced re-login (default `30`; must be ≥ `REFRESH_TOKEN_TTL_DAYS`) |
| `CORS_ORIGIN` | Allowed frontend origins (comma-separated); also used by the Origin check |
| `TRUST_PROXY` | Number of proxies in front of the API (2 in production) |
| `RATE_LIMIT_MAX` | Max auth attempts per window (default `10`) |
| `GLOBAL_RATE_LIMIT_MAX` | Global API requests per IP per window (default `300`) |
| `BCRYPT_COST` | bcrypt cost factor (default `12`) |
| `NODE_ENV`, `PORT` | Runtime settings |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | First admin account (seed only) |

## Scripts (`server/`)

| Script | What it does |
|---|---|
| `npm run dev` | Run the API with reload |
| `npm run build` | Generate the Prisma client and compile to `dist/` |
| `npm start` | Run the compiled API |
| `npm run typecheck` | Type-check without emitting |
| `npm run migrate:dev` | Create/apply a migration in development |
| `npm run migrate:deploy` | Apply migrations (production/CI) |
| `npm run seed` | Seed the demo dataset — demo users, categories and sample requests — plus the configured admin (idempotent; blocked in production unless `SEED_ALLOW_DEMO=true`) |
| `npm run seed:admin` | Create only the configured administrator (production-safe; never overwrites an existing account) |
| `npm test` | Run unit + integration tests |

## Testing

Tests run against a **real** PostgreSQL test database (`srm_test`), created by
`docker compose up`. See [`docs/TESTING.md`](docs/TESTING.md).

```bash
cd server
npm test
```

## Project layout

```
docker-compose.yml     # local PostgreSQL (dev + test)
docs/                  # architecture, testing and AI-usage notes
docs/decisions/        # architecture decision records
server/                # the API (see docs/ARCHITECTURE.md §6.1)
client/vercel.json     # Vercel SPA hosting + /api/* proxy to the API
render.yaml            # Docker API + managed PostgreSQL blueprint
```

## Deployment

The SPA is hosted on Vercel and rewrites `/api/*` to the API on Render, so the
API is same-origin and session cookies stay first-party. For the Vercel
project, set the Root Directory to `client`; Vercel builds the Vite app with
`npm run build` into `dist`. The `/api/*` rewrite target is set in
`client/vercel.json` — set `https://srm-api-j6x8.onrender.com` there to your
deployed API origin (Vercel's `vercel.json` does not interpolate environment
variables, so this value is literal). Add the deployed frontend origin to the
API's `CORS_ORIGIN` allowlist. The local frontend environment template is
`client/.env.example`. See `render.yaml`, `client/vercel.json` and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §5.2 and §16.
