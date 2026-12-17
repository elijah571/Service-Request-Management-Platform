# Service Request Management Platform

Customers submit service requests; admins assign them to agents; agents work them
through a defined lifecycle to resolution. Every change is recorded in an
append-only timeline.

This repository is a **modular monolith**: one Express 5 + TypeScript API, one
PostgreSQL database, and (from Phase 8) one React SPA. The full design,
including the security and scalability reasoning, is in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

- **Stack:** Node 22+, Express 5, TypeScript (strict), PostgreSQL 16, Prisma 7,
  Zod, bcryptjs, JWT (HS256), pino, Helmet, Vitest + Supertest, OpenAPI/Swagger.
- **API docs:** Swagger UI at `/api/docs`, raw spec at `/api/openapi.json`.

## Prerequisites

- Node.js 22 or newer
- Docker + Docker Compose (for local PostgreSQL)

## Quick start

```bash
# 1. Start PostgreSQL (dev + test databases) on host port 5544
docker compose up -d

# 2. Configure and install the API
cd server
cp .env.example .env            # the defaults match docker-compose.yml
npm install

# 3. Create the schema and the first admin
npm run migrate:deploy          # apply migrations
npm run prisma:generate         # generate the Prisma client
npm run seed                    # create the admin from SEED_ADMIN_* in .env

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

## Environment variables

All variables are validated at startup; the API refuses to start if any are
missing or invalid. See [`server/.env.example`](server/.env.example).

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Access-token signing key (≥ 32 chars) |
| `ACCESS_TOKEN_TTL` | Access-token lifetime (default `15m`) |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh-token lifetime in days (default `7`) |
| `CORS_ORIGIN` | Allowed frontend origins (comma-separated); also used by the Origin check |
| `TRUST_PROXY` | Number of proxies in front of the API (2 in production) |
| `RATE_LIMIT_MAX` | Max auth attempts per window (default `10`) |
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
| `npm run seed` | Create the first admin (idempotent) |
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
server/                # the API (see docs/ARCHITECTURE.md §6.1)
vercel.json            # SPA hosting + /api/* rewrite to the API (Phase 8)
render.yaml            # API + managed PostgreSQL blueprint
```

## Deployment

The SPA is hosted on Vercel and rewrites `/api/*` to the API on Render, so the
API is same-origin and session cookies stay first-party. See
`render.yaml`, `vercel.json` and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
§5.2 and §16.
