# Service Request Management Platform: Architecture and Engineering Decisions

| | |
|---|---|
| **Author** | Elijah Peter |
| **Status** | Living document, kept in sync with the code |
| **Last updated** | 18 December 2026 |

---

## 1. Summary

- Customers submit service requests. Administrators assign them to agents (Koonage engineers). Agents work them through a defined lifecycle to resolution. Every change is recorded in an append-only timeline.
- The system is a **modular monolith**: one Express 5 + TypeScript API, one PostgreSQL database and one React single-page app. Modules have clear boundaries, so one can be extracted later if measurements justify it. Architecture decisions are recorded under [`docs/decisions`](./decisions/).
- **Access control has three layers:** authentication on every protected route, role guards on admin routes, and scope filters inside every database query. Customers see only their own requests, and agents only the requests assigned to them.
- **Sessions** use short-lived access tokens and rotating refresh tokens in httpOnly cookies, so page scripts can never read a token.
- **Data integrity is enforced by the database as well as the code:** foreign keys, unique and check constraints, transactions, optimistic locking and idempotency keys.
- The target load (100,000 users, thousands of requests a day) is small for PostgreSQL. The scaling plan fixes what breaks first, based on numbers, instead of adding infrastructure early.

---

## 2. Context, goals and non-goals

### Problem
Koonage needs one place where customers raise service requests and staff manage them to resolution, with a clear record of what happened, when, and by whom.

### Goals
1. Customers can register, submit requests and follow their progress.
2. Administrators can see all requests, find them quickly and assign them to agents.
3. Agents see and work only the requests assigned to them.
4. No customer can see or change another customer's data. No customer or agent can use admin functions.
5. Every status change is recorded with who made it and when.
6. The code is easy to read, test, change and run in production.

### Users and roles

| Role | Who | What they can do | How the account is created |
|---|---|---|---|
| `CUSTOMER` | A business or person that buys support from Koonage (for example, a pharmacy owner) | Submit requests; see and track only their own; cancel while `OPEN`; reopen or confirm when `RESOLVED` | Self-registration |
| `AGENT` | A Koonage engineer | See only the requests assigned to them; move them through the work states (`IN_PROGRESS`, `ON_HOLD`, `RESOLVED`); see a dashboard of their own work | Created by an admin |
| `ADMIN` | A Koonage support lead or manager | See all requests; assign and reassign them; make any allowed status change, including cancelling; see the full dashboard; create agent accounts | Seed script only |

**Assignment gives one staff member ownership of a request.** Only admins assign. The assignee must be staff (`AGENT` or `ADMIN`); anyone else is rejected with `400 INVALID_ASSIGNEE`. **Access follows the assignment:** when a request is reassigned, the old agent loses access to it at once, and the new agent gains it.

### Non-goals (this version)
- Email, SMS or push notifications
- File attachments and comment threads
- SLAs, due dates and automatic escalation
- Staff account lifecycle: deactivating accounts and password resets (admins are created by the seed script, and agents by admins)
- Editing a request after it is submitted
- Multi-tenancy (several client companies in one system)

These are planned in [Future improvements](#17-future-improvements).

---

## 3. Requirements traceability

| Requirement | How it is met | Where |
|---|---|---|
| Registration and login | Email + password, bcrypt hashing; short-lived access token and rotating refresh token in httpOnly cookies | `modules/auth` |
| Authentication and authorization | `authenticate` middleware, `authorize(role)` guard, ownership scoping in services | `middleware/`, `requests.service.ts` |
| At least two roles (Customer, Administrator) | Three roles: `CUSTOMER`, `AGENT`, `ADMIN`; registration always creates `CUSTOMER`; admins create agents | `users` table, `modules/users`, seed script |
| Categories | Active categories are listed for request forms; admins create and deactivate categories; existing category values are migrated into a lookup table | `modules/categories`, `request_categories` |
| Request with title, description, category, priority, status | `POST /api/v1/requests`, validated by Zod; status starts at `OPEN` | `modules/requests` |
| Customers view their own requests | Every customer query is filtered by `customer_id` | `scopeFor(user)` |
| Administrators view all requests | Admin scope has no filter | `scopeFor(user)` |
| Agents work their assigned requests | Agent scope is filtered by `assignee_id` | `scopeFor(user)` |
| Assign requests | `PATCH /api/v1/requests/:id/assignee`; the assignee must be staff | `modules/requests` |
| Update request status | `PATCH /api/v1/requests/:id/status`, checked against a transition table | `requests.policy.ts` |
| History of status changes | Append-only `request_events`, written in the same transaction as the change | `request_events` table |
| Customers track progress | Request detail returns the full timeline | `GET /api/v1/requests/:id` |
| Dashboard: total, by status, pending, resolved | One grouped query, scoped by role | `GET /api/v1/dashboard/summary` |
| Search and filtering | Text search, filters, sorting, pagination | `GET /api/v1/requests` |
| Notifications | In-app feed created on new request, assignment and status/note changes; bell with unread badge | `modules/notifications`, `notifications` table |
| Validation and error handling | Zod schemas, one error format, central error handler | `middleware/validate.ts`, `middleware/errorHandler.ts` |
| Testing | Unit tests for rules; integration tests against real PostgreSQL; CI | `server/tests`, GitHub Actions |
| Documentation | README, this document, OpenAPI at `/api/docs`, testing guide, AI usage note | `docs/` |

---

## 4. Assumptions and capacity estimates

These estimates drive the design. They are written down so they can be checked and challenged.

| Item | Assumption | Result |
|---|---|---|
| Registered users | 100,000 | |
| Daily active users | 10% of registered | 10,000 per day |
| New requests | 5,000 per day | about 0.06 per second on average |
| Events per request | about 5 (created, assigned, three status changes) | 25,000 event writes per day, about 0.3 per second |
| Reads | about 20 API calls per active user per day | 200,000 per day, about 2–3 per second |
| Peak traffic | 10× average | about 30 reads and 3 writes per second |
| Data growth | about 2 KB per request and 0.5 KB per event, indexes included | about 8 GB per year |

**Conclusion:** one PostgreSQL instance and two small API instances handle this with a wide margin. The real risks are not raw throughput. They are:

- slow queries (text search, dashboard counts, deep pagination)
- connection limits
- correctness when two people change the same request at the same time

The design focuses on these.

---

## 5. System architecture

### 5.1 Style: modular monolith
There is one deployable API, split into modules: `auth`, `users`, `requests` and `dashboard`. Each module owns its routes, validation, business logic and queries. This gives clear boundaries without the costs of a distributed system: network calls between services, distributed transactions, and many deployments. Section 12 covers the trade-off.

### 5.2 Context and deployment

```mermaid
flowchart LR
    U["Customer / Agent / Admin<br/>(browser)"] -->|"HTTPS, one origin"| V["Vercel<br/>React SPA + /api proxy"]
    V -->|"/api/* rewrite, HTTPS"| API["Express API<br/>Render web service"]
    API -->|"TLS, connection pool"| DB[("PostgreSQL 16<br/>Render managed")]
    API -.->|structured logs| LOG["Render log stream"]
```

The browser talks to one origin only: the Vercel domain. Vercel serves the SPA from its CDN and forwards every `/api/*` request to the API on Render. To the browser, the API is same-origin, so session cookies are first-party and can be `SameSite=Strict`, and no CORS is needed. Locally, the Vite dev server does the same forwarding. The API keeps no session state in memory, so more instances can be added behind the load balancer without code changes.

### 5.3 Technology choices

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, Redux Toolkit Query | Typed UI, shared Redux store and server-state caching with tag-based invalidation |
| API | Node.js 22, Express 5, TypeScript (strict) | Small and explicit; Express 5 forwards async errors to the error handler |
| Validation | Zod | One schema gives both runtime validation and TypeScript types |
| Database | PostgreSQL 16 | Relational data, transactions, constraints, trigram search indexes |
| Data access | Prisma 7 | Typed queries, migrations, readable schema |
| Auth | bcrypt; short-lived JWT access token (HS256) + rotating refresh token, both in httpOnly cookies | JavaScript never sees a token; a stolen refresh token is detected when it is reused |
| Logging | pino | Fast structured JSON logs with redaction |
| Tests | Vitest + Supertest | Fast; exercises the real HTTP layer |
| API docs | OpenAPI 3 + Swagger UI | Standard and interactive |

---

## 6. Backend design

### 6.1 Folder structure

```
service-request-management-platform/
├── .github/workflows/ci.yml     # type check + tests on every push
├── docker-compose.yml           # local PostgreSQL (dev + test databases)
├── docs/                        # architecture, API, testing, AI usage
├── client/                      # React SPA
│   └── src/
│       ├── api/                 # HTTP client and typed API calls
│       ├── auth/                # auth context and route guards
│       ├── components/
│       └── pages/
└── server/
    ├── prisma/
    │   ├── schema.prisma
    │   ├── migrations/
    │   └── seed.ts
    ├── src/
    │   ├── config/
    │   │   └── env.ts               # configuration, validated at startup
    │   ├── lib/
    │   │   ├── prisma.ts            # one shared Prisma client
    │   │   ├── redis.ts             # scoped cache and shared limiter connection
    │   │   ├── logger.ts            # pino logger with redaction
    │   │   ├── jwt.ts               # sign and verify access tokens
    │   │   ├── cookies.ts           # cookie names and secure options
    │   │   └── password.ts          # bcrypt hash and compare
    │   ├── middleware/
    │   │   ├── authenticate.ts      # read access cookie, verify JWT, load user
    │   │   ├── authorize.ts         # role guard
    │   │   ├── originCheck.ts       # CSRF defense: reject foreign Origin
    │   │   ├── validate.ts          # Zod validation
    │   │   ├── rateLimit.ts
    │   │   └── errorHandler.ts
    │   ├── modules/
    │   │   ├── categories/          # managed request categories
    │   │   ├── auth/
    │   │   │   ├── auth.routes.ts
    │   │   │   ├── auth.controller.ts
    │   │   │   ├── auth.service.ts
    │   │   │   ├── auth.tokens.ts        # issue, rotate and revoke refresh tokens
    │   │   │   └── auth.schemas.ts
    │   │   ├── users/
    │   │   │   ├── users.routes.ts
    │   │   │   ├── users.controller.ts
    │   │   │   ├── users.service.ts
    │   │   │   └── users.schemas.ts
    │   │   ├── requests/
    │   │   │   ├── requests.routes.ts
    │   │   │   ├── requests.controller.ts
    │   │   │   ├── requests.service.ts
    │   │   │   ├── requests.schemas.ts
    │   │   │   └── requests.policy.ts   # transition rules (pure functions)
    │   │   ├── dashboard/
    │   │   │   ├── dashboard.routes.ts
    │   │   │   ├── dashboard.controller.ts
    │   │   │   └── dashboard.service.ts
    │   │   └── notifications/       # in-app notification feed + event emitters
    │   │       ├── notifications.routes.ts
    │   │       ├── notifications.controller.ts
    │   │       ├── notifications.service.ts
    │   │       └── notifications.schemas.ts
    │   ├── utils/
    │   │   ├── AppError.ts
    │   │   └── pagination.ts
    │   ├── routes.ts                # mounts module routers under /api/v1
    │   ├── app.ts                   # builds the Express app (imported by tests)
    │   └── server.ts                # starts the HTTP server, graceful shutdown
    └── tests/
        ├── unit/
        └── integration/
```

### 6.2 Layers

| Layer | Responsible for | Must not |
|---|---|---|
| Route | Mapping a URL to its middleware chain and controller | Contain business logic |
| Middleware | Authentication, role guard, validation, rate limiting | Know specific business rules |
| Controller | Reading validated input, calling the service, choosing the status code and response shape | Query the database |
| Service | Business rules, ownership scoping, transactions | Use `req` or `res` |
| Policy | Pure functions: status transitions and permissions | Perform any I/O |
| Prisma | Data access | — |

**Rules**
- Dependencies point one way: route → controller → service → Prisma.
- Services never import Express. They can be called from tests, scripts or a future background worker.
- A module writes only to the tables it owns. Read-only reporting (the dashboard) may read across modules.
- There is no separate repository layer. Prisma is already a typed data-access layer, and another wrapper would add code without adding value. This should be revisited if queries become complex or the ORM ever needs replacing.

### 6.3 Request pipeline

```mermaid
flowchart TD
    A["HTTP request"] --> B["helmet, cookie parser, JSON body max 100 KB"]
    B --> C["Request logger with request id"]
    C --> O["Origin check on POST, PATCH, DELETE"]
    O --> D["Router /api/v1"]
    D --> E["Rate limiter (auth routes only)"]
    E --> F["authenticate: read access cookie, verify JWT, load user"]
    F --> G["authorize: role check"]
    G --> H["validate: Zod on params, query, body"]
    H --> I["Controller"]
    I --> J["Service: rules, ownership scope, transaction"]
    J --> K["Prisma"]
    K --> L[("PostgreSQL")]
    O & F & G & H & J -.->|error| X["errorHandler: one JSON error format"]
```

Each step can stop the request early with a clear error. Public routes (`/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/health`, `/ready`) skip the access-token check. Refresh and logout use the refresh cookie instead.

---

## 7. Data model

### 7.1 Entity relationship diagram

```mermaid
erDiagram
    USERS ||--o{ SERVICE_REQUESTS : submits
    USERS |o--o{ SERVICE_REQUESTS : "is assigned"
    REQUEST_CATEGORIES ||--o{ SERVICE_REQUESTS : classifies
    SERVICE_REQUESTS ||--o{ REQUEST_EVENTS : "has timeline"
    USERS ||--o{ REQUEST_EVENTS : performs
    USERS ||--o{ REFRESH_TOKENS : "has sessions"
    USERS ||--o{ NOTIFICATIONS : receives
    SERVICE_REQUESTS |o--o{ NOTIFICATIONS : "referenced by"

    USERS {
        uuid id PK
        varchar name
        varchar email UK "stored lowercase"
        varchar password_hash "bcrypt"
        user_role role "CUSTOMER, AGENT or ADMIN"
        timestamptz created_at
        timestamptz updated_at
    }

    SERVICE_REQUESTS {
        uuid id PK
        int reference_no UK "shown as SR-00042"
        varchar title "max 150"
        text description "max 5000"
        uuid category_id FK
        request_priority priority "default MEDIUM"
        request_status status "default OPEN"
        uuid customer_id FK
        uuid assignee_id FK "nullable"
        int version "optimistic lock"
        uuid idempotency_key "nullable"
        char idempotency_hash "nullable SHA-256"
        timestamptz resolved_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    REQUEST_CATEGORIES {
        uuid id PK
        varchar name UK
        varchar description "nullable"
        boolean is_active
        uuid created_by_id FK "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    REQUEST_EVENTS {
        uuid id PK
        uuid request_id FK
        uuid actor_id FK
        event_type type
        request_status from_status "nullable"
        request_status to_status "nullable"
        uuid from_assignee_id FK "nullable"
        uuid to_assignee_id FK "nullable"
        varchar note "max 500, nullable"
        timestamptz created_at
    }

    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        uuid family_id "one per sign-in"
        char token_hash UK "keyed HMAC-SHA256, raw token never stored"
        uuid replaced_by_id FK "nullable"
        timestamptz expires_at "sliding per-token"
        timestamptz family_expires_at "nullable, absolute family cap"
        timestamptz revoked_at "nullable"
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK "recipient"
        notification_type type "NEW_REQUEST, REQUEST_ASSIGNED, STATUS_CHANGED, NOTE_ADDED"
        varchar message "denormalised, max 255"
        uuid request_id FK "nullable, deep-link"
        timestamptz read_at "nullable"
        timestamptz created_at
    }
```

| Enum | Values |
|---|---|
| `user_role` | `CUSTOMER`, `AGENT`, `ADMIN` |
| `request_status` | `OPEN`, `IN_PROGRESS`, `ON_HOLD`, `RESOLVED`, `CLOSED`, `CANCELLED` |
| `request_priority` | `LOW`, `MEDIUM`, `HIGH`, `URGENT` |
| `event_type` | `CREATED`, `STATUS_CHANGED`, `ASSIGNMENT_CHANGED` |

Request categories live in `request_categories` rather than a PostgreSQL enum.
The migration seeds the original six names and preserves every existing
request's category association. Admins can add categories and deactivate them;
inactive categories remain attached to old requests but cannot be selected for
new submissions.

### 7.2 Design notes

- **Current state and history are separate.** `service_requests` holds the current status and assignee, for fast reads. `request_events` holds the full history and is append-only: rows are never updated or deleted. One table records creation, status changes and assignment changes, so the customer timeline and the admin audit trail come from one query.
- **Primary keys are UUIDs.** They can be generated anywhere and cannot be guessed. This is defense in depth only; access is still checked on every request. `reference_no`, shown as `SR-00042`, gives people a short number to quote.
- **Optimistic locking.** `version` increases by one on every change. An update succeeds only if the client sends the version it last saw.
- **Idempotency.** A unique constraint on `(customer_id, idempotency_key)` stops concurrent retries from creating duplicate requests. The transaction commits the request, its creation event and a SHA-256 fingerprint of the validated payload together. Replays with the same body return the original request; reusing a key with a different body returns `409 IDEMPOTENCY_KEY_REUSED`.
- **Consistent list reads.** A list page and its total count are read in one repeatable-read transaction so concurrent writes cannot make the rows disagree with the pagination metadata.
- **Refresh tokens are stored as a keyed hash** (HMAC-SHA256 with the server secret), so a database leak alone cannot verify or reverse a token. Each sign-in starts a token *family*. Every refresh replaces the token and records `replaced_by_id`, which makes reuse detectable; `family_expires_at` is an absolute ceiling, carried forward unchanged on each rotation, that bounds how long a stolen family can be renewed.
- **Notifications are denormalised and emitted after commit.** The recipient's message is stored as plain text at creation time, so the feed renders without joins. Emission happens after the triggering transaction commits and never throws into the request path — a notification failure can't roll back or 500 the action that caused it.
- **Timestamps** are `timestamptz`, stored in UTC. The client shows them in the user's time zone.
- **Enums** are database types, so the database itself rejects invalid values.
- **No hard deletes** of requests or events. Foreign keys use `RESTRICT`, so history can never be orphaned.
- **Check constraints** ensure each event row has the fields its type needs. For example, a `STATUS_CHANGED` row must have `to_status`.
- **Emails** are trimmed and lowercased before saving, and they are unique.

### 7.3 Indexes

| Index | Serves |
|---|---|
| `users(email)` unique | Login and duplicate-account check |
| `service_requests(customer_id, created_at DESC)` | A customer's list, newest first |
| `service_requests(status, created_at DESC)` | Admin list filtered by status; dashboard counts |
| `service_requests(assignee_id, status)` | An agent's queue and dashboard; the "unassigned" filter |
| `service_requests(category_id, status)` | Category/status filters and admin views |
| `request_categories(is_active, name)` | Active category picker and admin category management |
| `service_requests(customer_id, idempotency_key)` unique | Duplicate-submission protection |
| `service_requests(reference_no)` unique | Lookup by reference number |
| GIN trigram on `title` and `description` | Case-insensitive search with `ILIKE '%term%'` |
| `request_events(request_id, created_at)` | Timeline for one request |
| `refresh_tokens(token_hash)` unique | Finding the token on every refresh |
| `refresh_tokens(family_id)` | Revoking a whole session on reuse or logout |
| `notifications(user_id, created_at DESC)` | A user's notification feed, newest first |
| `notifications(user_id, read_at)` | Unread-count badge poll and `?unread=true` filter |

Indexes exist only for known query patterns, because each index slows down writes. More are added when slow-query data shows a need.

---

## 8. Request lifecycle

### 8.1 States

```mermaid
stateDiagram-v2
    [*] --> OPEN: customer submits
    OPEN --> IN_PROGRESS: agent or admin
    OPEN --> ON_HOLD: agent or admin
    OPEN --> RESOLVED: agent or admin
    OPEN --> CANCELLED: admin or owner
    IN_PROGRESS --> ON_HOLD: agent or admin
    IN_PROGRESS --> RESOLVED: agent or admin
    IN_PROGRESS --> CANCELLED: admin
    ON_HOLD --> IN_PROGRESS: agent or admin
    ON_HOLD --> CANCELLED: admin
    RESOLVED --> IN_PROGRESS: admin or owner, reopen
    RESOLVED --> CLOSED: admin or owner, confirm
    CLOSED --> [*]
    CANCELLED --> [*]
```

### 8.2 Transition rules

| From | To | Admin | Agent (assignee) | Customer (owner) |
|---|---|---|---|---|
| `OPEN` | `IN_PROGRESS`, `ON_HOLD`, `RESOLVED` | Yes | Yes | No |
| `OPEN` | `CANCELLED` | Yes | No | Yes |
| `IN_PROGRESS` | `ON_HOLD`, `RESOLVED` | Yes | Yes | No |
| `IN_PROGRESS` | `CANCELLED` | Yes | No | No |
| `ON_HOLD` | `IN_PROGRESS` | Yes | Yes | No |
| `ON_HOLD` | `CANCELLED` | Yes | No | No |
| `RESOLVED` | `IN_PROGRESS` (reopen) | Yes | No | Yes |
| `RESOLVED` | `CLOSED` (confirm) | Yes | No | Yes |
| `CLOSED`, `CANCELLED` | none (final states) | No | No | No |

**The principle:** agents do the work; admins can also cancel; customers decide whether the fix worked.

The rules live in one place, `requests.policy.ts`, stored as data:

```ts
const TRANSITIONS: Record<Role, Partial<Record<RequestStatus, RequestStatus[]>>> = {
  ADMIN: {
    OPEN: ['IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CANCELLED'],
    IN_PROGRESS: ['ON_HOLD', 'RESOLVED', 'CANCELLED'],
    ON_HOLD: ['IN_PROGRESS', 'CANCELLED'],
    RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  },
  AGENT: {
    OPEN: ['IN_PROGRESS', 'ON_HOLD', 'RESOLVED'],
    IN_PROGRESS: ['ON_HOLD', 'RESOLVED'],
    ON_HOLD: ['IN_PROGRESS'],
  },
  CUSTOMER: {
    OPEN: ['CANCELLED'],
    RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  },
};
```

The scope filter (section 10) runs first. An agent can only reach requests assigned to them, and a customer only their own, so the policy only decides *which move* is allowed. The service checks the policy before every change. The policy does no I/O, so every rule has a unit test. A move that is not in the table returns `409 INVALID_STATUS_TRANSITION`.

`resolved_at` is set when a request enters `RESOLVED`, and cleared if it is reopened.

### 8.3 Dashboard definitions

| Metric | Definition |
|---|---|
| Total | All requests in the caller's scope: everything for admins, assigned requests for agents, own requests for customers |
| Pending | `OPEN` + `IN_PROGRESS` + `ON_HOLD` |
| Resolved | `RESOLVED` + `CLOSED` |
| Cancelled | `CANCELLED` (counted separately, never as resolved) |
| Unassigned (admin only) | Pending requests with no assignee |

These are written down so everyone means the same thing by "resolved".

---

## 9. API design

### 9.1 Conventions
- REST and JSON, versioned under `/api/v1`.
- **Authentication uses cookies set by the server** (see Session design in section 10). The browser sends them automatically; client code never reads or stores a token.
- A success response is `{ "data": ... }`. A list response is `{ "data": [...], "meta": { "page", "pageSize", "total", "totalPages" } }`.
- An error response is `{ "error": { "code", "message", "details" } }`, where `code` is stable and machine-readable.
- Pagination uses `page` (default 1) and `pageSize` (default 20, maximum 100).
- Sorting uses `sortBy`, which must be one of `createdAt`, `updatedAt` or `priority`, and `sortOrder` (`asc` or `desc`).
- **Actions, not generic updates.** Status and assignment have their own endpoints instead of one `PATCH /requests/:id`. Each action has its own rules, permissions and timeline event, so each gets its own endpoint and validation.

### 9.2 Endpoints

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Liveness: the process is running |
| GET | `/api/ready` | Public | Readiness: the database responds |
| POST | `/api/v1/auth/register` | Public | Create a customer account and sign in |
| POST | `/api/v1/auth/login` | Public | Sign in; sets the access and refresh cookies |
| POST | `/api/v1/auth/refresh` | Refresh cookie | Rotate the refresh token and issue a new access token |
| POST | `/api/v1/auth/logout` | Refresh cookie | Revoke the session and clear both cookies |
| GET | `/api/v1/auth/me` | Signed in | Current user |
| GET | `/api/v1/users?role=AGENT` | Admin | Staff list for the assignee picker and the team page |
| POST | `/api/v1/users` | Admin | Create an agent account (this endpoint cannot create admins) |
| GET | `/api/v1/categories` | Signed in | List active categories |
| GET | `/api/v1/categories?includeInactive=true` | Admin | Include inactive categories |
| POST | `/api/v1/categories` | Admin | Create a request category |
| PATCH | `/api/v1/categories/:id` | Admin | Rename, describe, activate or deactivate a category |
| POST | `/api/v1/requests` | Customer | Submit a request (optional `Idempotency-Key` header) |
| GET | `/api/v1/requests` | Signed in | List, scoped: customers see their own, agents their assigned, admins all |
| GET | `/api/v1/requests/:id` | Owner, assignee or admin | Request detail with timeline |
| PATCH | `/api/v1/requests/:id/status` | Owner, assignee or admin, per the rules | Change status: `{ status, note?, version }` |
| PATCH | `/api/v1/requests/:id/assignee` | Admin | Assign or unassign: `{ assigneeId or null, version }` |
| GET | `/api/v1/dashboard/summary` | Signed in | Counts, scoped by role |
| GET | `/api/v1/notifications` | Signed in | Own notification feed (paginated); `meta.unreadCount` included; `?unread=true` filters |
| GET | `/api/v1/notifications/unread-count` | Signed in | Unread count only (lightweight badge poll) |
| PATCH | `/api/v1/notifications/read` | Signed in | Mark read: `{ ids: [...] }` or `{ all: true }` |

**List filters:** `q` (searches title and description), `status` (comma-separated), `priority`, `categoryId` (a category UUID) and `assigneeId` (a user ID or `unassigned`), plus pagination and sorting.

### 9.3 Status and error codes

| HTTP | `code` | When |
|---|---|---|
| 200 / 201 | — | Success / created. Replaying an idempotent create with the same payload returns 200 with the original request. |
| 400 | `VALIDATION_ERROR` | Input fails the schema; `details` lists each field |
| 400 | `INVALID_ASSIGNEE` | The chosen assignee does not exist or is not staff (`AGENT` or `ADMIN`) |
| 401 | `UNAUTHORIZED` | Access token missing, invalid or expired (the client then calls `/auth/refresh` once), or the refresh token is invalid |
| 403 | `FORBIDDEN` | Signed in, but the role is not allowed |
| 403 | `FORBIDDEN_ORIGIN` | A state-changing request came from another site (CSRF defense) |
| 404 | `NOT_FOUND` | The resource does not exist **or** belongs to someone else |
| 409 | `EMAIL_TAKEN`, `IDEMPOTENCY_KEY_REUSED`, `INVALID_STATUS_TRANSITION`, `VERSION_CONFLICT`, `REQUEST_FINALIZED` | The request conflicts with the current state (for example, reusing an idempotency key with a different body) |
| 429 | `RATE_LIMITED` | Too many attempts |
| 500 | `INTERNAL_ERROR` | Unexpected error; details are logged, never returned |
| 503 | `SERVICE_UNAVAILABLE` | The database cannot be reached |

Full request and response schemas are in OpenAPI at `/api/docs`.

---

## 10. Engineering challenge 1: Security

> *How would you prevent one customer from accessing another customer's service requests, or unauthorized users from accessing administrative functionality?*

The main risk is **broken object-level authorization** (number 1 on the OWASP API Security Top 10): a signed-in user changes an ID in the URL and reads someone else's data. The defense has several layers, so a single mistake does not expose data.

**1. Every protected route requires a valid identity.**
The `authenticate` middleware reads the access token from its httpOnly cookie, checks the signature, algorithm (`HS256` only) and expiry, then loads the user from the database. If the user no longer exists, the request is rejected. The token carries only the user ID (`sub`). **The role always comes from the database**, so a demoted or deleted user loses access on their next request, not when their token expires.

**2. Admin functions are guarded at the route.**
Admin-only routes (assigning requests, creating agents, listing staff, and managing categories) use `authorize('ADMIN')`, so customers and agents get `403`. Creating a request uses `authorize('CUSTOMER')`. Because the guard is attached to each route, an admin endpoint is protected at the HTTP boundary.

**3. Ownership is enforced inside the query, not after it.**
One helper builds the filter used by every read and write:

```ts
function scopeFor(user: AuthUser): Prisma.ServiceRequestWhereInput {
  switch (user.role) {
    case 'ADMIN':
      return {};
    case 'AGENT':
      return { assigneeId: user.id };
    case 'CUSTOMER':
      return { customerId: user.id };
  }
}

// Used by detail, status change, list and dashboard
const request = await prisma.serviceRequest.findFirst({
  where: { id, ...scopeFor(user) },
});
if (!request) throw AppError.notFound('Service request not found');
```

Because the filter is part of the query, a request outside the caller's scope is never loaded into memory. Because there is only one helper, a new endpoint cannot forget the check. Because the `switch` covers every role, TypeScript reports an error if someone adds a new role without giving it a scope. When a request is reassigned, the old agent's filter stops matching it, so their access ends at once.

**4. Not found, never forbidden.**
A request outside the caller's scope (another customer's, or one not assigned to this agent) returns `404`, exactly like a request that does not exist, so nobody can learn which IDs are real. UUIDs make guessing hard, but that is only an extra layer.

**5. Identity and role never come from the client.**
- `customerId` always comes from the token, never from the request body.
- Registration always creates a `CUSTOMER`. Only admins can create `AGENT` accounts, and that endpoint cannot create admins. Admin accounts come only from the seed script, with the password taken from an environment variable.
- Zod schemas are strict, so unknown fields such as `role` are rejected.

**6. Other controls**

| Threat | Control |
|---|---|
| Password theft from the database | bcrypt with cost factor 12; passwords limited to 72 bytes (bcrypt's input limit) |
| Brute force and credential stuffing | Global API limit plus a stricter login/register/reset limit; Redis shares counters across instances |
| Account enumeration | Same error for a wrong email and a wrong password; a dummy hash is checked when the email does not exist, so response times match |
| SQL injection | Prisma uses parameterized queries; raw SQL appears only in migrations |
| Cross-site scripting | React escapes output; request text is never rendered as HTML |
| Token theft through XSS | Tokens live only in httpOnly cookies, so JavaScript cannot read them; 15-minute access tokens; refresh rotation with reuse detection; HTTPS only; tokens never logged |
| Cross-site request forgery (CSRF) | `SameSite=Strict` cookies; unsafe production requests require an allowlisted Origin or Referer and reject missing or foreign sources with `403 FORBIDDEN_ORIGIN` |
| Secret leakage | Secrets live only in environment variables; the app will not start if `JWT_SECRET` is shorter than 32 characters |
| Large payloads and denial of service | 100 KB body limit, field length limits, `pageSize` of at most 100 |
| Cross-origin abuse | Exact CORS allowlist; Helmet CSP, HSTS in production, `nosniff`, and frame denial; HTTPS enforced behind the configured trusted proxy |
| Missing authentication on a new API route | Global `/api/v1` auth guard; only the explicit public-route allowlist is exempt |
| Excessive database privileges | Compose API uses a DML-only database role; `DIRECT_URL` is reserved for migrations |
| Leaking internals | 500 responses carry a generic message; details go only to the logs |

**7. Tests prove it.** Integration tests check that:
- customer A cannot read, list, change or count customer B's requests
- an agent cannot see requests assigned to another agent, or unassigned ones
- an agent loses access when a request is reassigned
- customers and agents get `403` on admin routes
- sending `"role": "ADMIN"` at registration is rejected

### Session design: httpOnly cookies and refresh-token rotation

Tokens are kept where JavaScript cannot reach them. Even if an attacker manages to run a script in the page, it cannot read the tokens and send them elsewhere.

| Cookie | Contents | Lifetime | Flags | Sent to |
|---|---|---|---|---|
| `srm_access` | Signed JWT with one claim, `sub` (the user ID) | 15 minutes | `HttpOnly`, `Secure`, `SameSite=Strict` | All `/api` routes |
| `srm_refresh` | Random 256-bit opaque token; only a keyed HMAC-SHA256 of it is stored | 7 days sliding, 30 days absolute | `HttpOnly`, `Secure`, `SameSite=Strict` | Only `/api/v1/auth` (refresh and logout) |

The refresh cookie's path is narrow, so the long-lived token travels on as few requests as possible. Each refresh rotates the token (single-use); replaying a superseded token is treated as theft and revokes the whole family. A family also has a hard absolute lifetime (`REFRESH_TOKEN_ABSOLUTE_TTL_DAYS`, default 30) so a stolen family cannot be renewed indefinitely, and every refresh failure returns the same opaque `401` so token state cannot be probed.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant X as Attacker
    participant A as API
    participant D as Database
    B->>A: POST /auth/login (email, password)
    A->>D: store hash of refresh token R1, new family F
    A-->>B: Set-Cookie access (15 min) and refresh R1
    Note over B,A: 15 minutes later the access token expires
    B->>A: GET /requests
    A-->>B: 401 UNAUTHORIZED
    B->>A: POST /auth/refresh with R1
    A->>D: R1 unused? revoke R1, store R2 in family F
    A-->>B: Set-Cookie new access and refresh R2
    B->>A: GET /requests (retry)
    A-->>B: 200 OK
    Note over X,A: Later, a stolen copy of R1 is replayed
    X->>A: POST /auth/refresh with R1
    A->>D: R1 already used, revoke every token in family F
    A-->>X: 401 UNAUTHORIZED
    Note over B,A: The real user's R2 is revoked too, so they sign in again
```

**Rules**
1. Each refresh token works **once**. Using it revokes it and issues a new one in the same family.
2. The rotation is atomic: `UPDATE … WHERE id = ? AND revoked_at IS NULL`. If two requests race, only one of them wins.
3. **Reuse detection:** if a token that was already used comes back, someone has a copy. The API revokes the whole family, which signs out both the attacker and the real user. The real user simply signs in again.
4. Logout revokes the family and clears both cookies.
5. The access token lives only 15 minutes, and the user is loaded from the database on every request, so a revoked session or a removed role stops working quickly.

**Known trade-off:** two browser tabs can try to refresh at the same moment. The second tab would present a token that was just used and trigger reuse detection. The client prevents this by allowing only one refresh at a time across tabs (using the Web Locks API). The other tab waits, then uses the new cookie.

**Why same-origin matters:** the SPA and the API run on different hosting providers. If the browser called Render directly, these cookies would be third-party cookies, which Safari blocks. The Vercel rewrite puts the API on the SPA's own origin, so the cookies are first-party in every browser.

---

## 11. Engineering challenge 2: Scalability

> *How would you modify your architecture to support 100,000 users and thousands of daily service requests?*

Section 4 estimates about 3 writes and 30 reads per second at peak. PostgreSQL handles thousands of simple queries per second on modest hardware. So the answer is **not** to split into microservices. It is to measure, then fix what breaks first.

**Already in place**
- A stateless API: access tokens are self-contained and refresh tokens live in the database, not in instance memory. So instances can be added behind the load balancer without code changes.
- Indexes for every list and filter in the app, including trigram indexes for search.
- Pagination on every list, with a hard maximum page size.
- A bounded database connection pool in each instance.

**What breaks first, and the fix**

| # | Bottleneck as usage grows | Fix |
|---|---|---|
| 1 | **Database connections.** Each API instance opens a pool, so more instances can exceed PostgreSQL's connection limit. | Size pools deliberately (instances × pool size < `max_connections`), then add PgBouncer in transaction mode. |
| 2 | **Dashboard counts** run a `GROUP BY` on cache expiry. | Redis caches scoped summaries for 5 seconds. Later, keep counters updated in the same transaction as each status change, or use a materialized view. |
| 3 | **Deep pagination.** `OFFSET 50000` and `COUNT(*)` get slower as tables grow. | Keyset (cursor) pagination on `(created_at, id)`, and approximate counts for large results. |
| 4 | **Text search** gets heavier and needs relevance ranking. | PostgreSQL full-text search (`tsvector` with a GIN index). A dedicated search engine such as OpenSearch only if requirements outgrow it. |
| 5 | **Rate limits** add Redis round trips. | Redis shares global and authentication counters across instances; monitor Redis latency and availability. |
| 6 | **Slow side work** (emails, notifications, exports) would block requests. | A queue (for example BullMQ on Redis) with background workers, plus the transactional outbox pattern: the event and an outbox row are written in one transaction, so every committed change produces its notification. |
| 7 | **Read load** from admins and reports. | A read replica for dashboards and reports; writes stay on the primary. |
| 8 | **Table growth** over the years. | Archive closed requests older than N months; partition `request_events` by month once it reaches tens of millions of rows. |

**Measure before scaling.** Track p95 and p99 latency per endpoint, error rates, `pg_stat_statements` and slow-query logs. Each step above is triggered by a measured problem, not added in advance.

**When to split into services.** Only when there is a concrete reason: separate teams owning separate parts, or a part with a very different load profile (for example notifications or search indexing). The module boundaries in the code make that extraction straightforward.

---

## 12. Engineering challenge 3: Engineering decisions and trade-offs

> *What technical decisions did you make, what trade-offs did you consider, and what would you improve if given additional development time?*

| Decision | Chosen | Alternatives | Why | Cost accepted | Revisit when |
|---|---|---|---|---|---|
| Architecture | Modular monolith | Microservices | One deployment, real transactions, simple debugging | Modules share one database and one release | Teams or load profiles need independence |
| Database | PostgreSQL | MongoDB | Relations, transactions, constraints, trigram search | Schema changes need migrations | — |
| Data access | Prisma | Raw SQL, Knex, Drizzle | Typed queries, migrations, readable schema | Less control over complex SQL; raw SQL is used for trigram indexes and check constraints | Complex reporting queries appear |
| Framework | Express 5 | NestJS, Fastify | Small and explicit; the structure is visible in the code | We enforce the structure ourselves instead of a framework | The team grows and needs stronger conventions |
| Sessions | 15-minute JWT access token + rotating refresh token, both in httpOnly `SameSite=Strict` cookies; the API is made same-origin by a Vercel rewrite | Bearer token in `localStorage`; server sessions in Redis | JavaScript can't read tokens; a stolen refresh token is detected on reuse; access checks need no session lookup | A `refresh_tokens` table; CSRF must be handled; tabs must coordinate refreshes; all API traffic passes through the Vercel proxy | A mobile app or third-party clients need Bearer tokens |
| Permission source | Load the user from the database on each request | Trust a role claim inside the JWT | Role changes take effect immediately | One primary-key lookup per request | Very high traffic, then add a short cache |
| History | One append-only `request_events` table | Separate status-history and assignment tables | One timeline query that doubles as an audit trail | Some columns are empty for some event types (guarded by check constraints) | Many more event types, then a JSON payload column |
| Staff roles | Three roles: customer, agent (engineer), admin | Two roles, with every staff member an admin | Least privilege: engineers see and change only their assigned work | More permission rules and tests | Roles need custom combinations, then move to permission-based access |
| Current assignee | `assignee_id` on the request | An assignments table as the source of truth | Fast list and filter queries | Assignment history lives in events, not in its own table | A request needs several assignees |
| Concurrency | Optimistic locking with `version` | Row locks (`SELECT … FOR UPDATE`) | No locks held while a person is thinking; the slower update gets a clear 409 | The client must send `version` and handle 409 | — |
| Duplicate submissions | Idempotency key + unique constraint | Disabling the submit button only | Safe even when the network retries | One extra column and index | — |
| Categories | PostgreSQL enum | A lookup table managed by admins | Existing requests keep a stable foreign key; business changes do not need schema migrations | One join when returning the category name | Categories need localization or a separate workflow |
| Pagination | Offset | Cursor (keyset) | Simple; supports page numbers in the UI | Slow on very deep pages | Tables reach millions of rows |
| API shape | Separate action endpoints for status and assignment | One generic `PATCH /requests/:id` | Each action has its own rules, permission and event | More endpoints | — |
| Layering | No repository layer | A repository per entity | Prisma is already a typed data layer | Services depend on Prisma directly | The ORM must change, or per-query caching is needed |

Improvements for additional time are listed, in priority order, in section 17.

---

## 13. Engineering challenge 4: Production readiness

> *What potential issues or failure points do you foresee if this application were deployed in a real production environment?*

| Failure point | Impact | In place now | Next step |
|---|---|---|---|
| Database down | Every request fails | `/api/ready` fails, so the platform stops sending traffic; database errors return 503, not stack traces | Managed database with failover, automated backups and point-in-time recovery |
| Connection exhaustion | Timeouts under load | Bounded pool per instance | PgBouncer; alert on connection count |
| Two admins update the same request | One silently overwrites the other | Optimistic locking returns `409 VERSION_CONFLICT`; the UI reloads | — |
| Double submit or network retry | Duplicate requests | Idempotency key + unique constraint; submit button disabled while sending | — |
| Status saved but history missing | Broken audit trail | Status change and event in one transaction; check constraints | — |
| Stolen session | Account takeover | httpOnly cookies; 15-minute access tokens; refresh rotation whose reuse detection revokes the whole session; logout revokes the session | An active-sessions page and "sign out everywhere" |
| Two tabs refresh at the same moment | The user is signed out unexpectedly | One refresh at a time across tabs (Web Locks API) | A short server-side grace period for a just-rotated token |
| Proxies hide the client IP | Rate limits hit the proxy instead of each user | `TRUST_PROXY` set to the real number of hops (Vercel and Render), checked after deploy | — |
| Refresh tokens pile up | The table keeps growing | Unique index on `token_hash`; a user's expired tokens are deleted when they sign in | A scheduled cleanup job |
| Role removed while a token is still valid | A former admin keeps access | User and role loaded from the database on every request | — |
| A staff member leaves Koonage | Their account can still sign in | An admin reassigns their requests, which removes their access to them at once | An account deactivation flag checked in `authenticate`; because the user is loaded on every request, it takes effect immediately |
| Brute-force login | Account takeover | Per-IP rate limiting; generic error messages | Per-account backoff, CAPTCHA after repeated failures, breached-password check |
| Leaked `JWT_SECRET` | Anyone can create valid tokens | Secret only in environment variables; length checked at startup | Key IDs (`kid`) and scheduled key rotation |
| Bad migration or deploy | Downtime or data loss | Migrations run before the new version starts; readiness check gates traffic | Expand-and-contract migrations, a staging environment, one-step rollback |
| Redis unavailable | Requests cannot use shared cache or distributed limits | Production readiness checks Redis; startup requires its TLS URL | Alert on Redis readiness and latency; restore the managed Redis service |
| Silent errors | Customers discover problems first | Structured JSON logs with request IDs; graceful shutdown | Error tracking (for example Sentry); metrics and alerts on 5xx rate and p95 latency |
| Free hosting tiers | Slow first request after idle time; limited database guarantees | Acceptable for the demo | Always-on instances; a paid database plan with backups |
| Personal data in logs | Privacy breach | Cookie and authorization headers redacted; request bodies not logged | Data retention policy; restricted log access |
| Time zone mistakes | Wrong dates shown | `timestamptz` in UTC; formatting done in the client | — |

---

## 14. Testing strategy

| Level | What is tested | Tools |
|---|---|---|
| Unit | Transition rules for every role and state; the scoping helper; pure utilities | Vitest |
| Integration | Every endpoint, over HTTP, against a real PostgreSQL test database: auth, validation, permissions, transactions, conflicts | Vitest + Supertest |
| Security cases | Cross-customer access (read, list, update, dashboard); agents limited to their assigned requests, including after reassignment; customers and agents on admin routes; role injection; expired and tampered tokens | Integration suite |
| Session cases | Cookie flags; rotation (an old refresh token is rejected); reuse detection revokes the family; logout; Origin check | Integration suite |
| Continuous integration | Type check and the full test suite on every push, with a PostgreSQL service container | GitHub Actions |

**Why a real database instead of mocks:** the most important bugs here live in queries and access filters. A mocked database would pass while the real query leaks data.

Tests reset their tables before each run, so they do not depend on each other. Setup and commands are in `docs/TESTING.md`.

---

## 15. Frontend design

- **Pages by role.**
  - Customers: My requests, New request, and Request detail (with cancel, reopen and confirm).
  - Agents: My dashboard, My assigned requests, and Request detail with status controls.
  - Admins: Dashboard, All requests, Request detail with assign and status controls, and Team (list and add agents). Route guards only improve the experience; the API makes every access decision.
- **Notifications.** Every signed-in role has a header bell with an unread badge (polled) and a full notifications page; opening an item marks it read and deep-links to the request.
- **Server state** is managed with Redux Toolkit Query: generated query and mutation hooks, caching, loading and error states, polling, and tag-based refetching after changes. The HTTP/refresh/envelope logic stays in a single fetch client that RTK Query wraps (see ADR-005).
- **The API client** calls `/api` on the same origin, so cookies travel automatically and no code touches a token. On `401` it calls `/auth/refresh` once (one refresh at a time across tabs, using the Web Locks API) and retries the original call. If the refresh fails, it goes to the login page. It turns API errors into readable messages and shows "This request was changed by someone else. Reload to see the latest." on `409 VERSION_CONFLICT`.
- **On page load**, the app calls `GET /auth/me` to find out whether the user is signed in.
- **Forms** apply the same rules as the API (required fields, lengths) for fast feedback. The API still validates everything.
- **New requests** send an `Idempotency-Key` that is generated when the form opens.

---

## 16. Deployment and configuration

```mermaid
flowchart LR
    GH["GitHub repository"] -->|every push| CI["GitHub Actions<br/>type check + tests"]
    GH -->|auto deploy| V["Vercel<br/>builds the client"]
    GH -->|auto deploy| R["Render<br/>builds the API"]
    V -->|"/api/* rewrite"| R
    R -->|"prisma migrate deploy<br/>before start"| DB[("Render PostgreSQL")]
```

| Variable | Used by | Purpose |
|---|---|---|
| `DATABASE_URL` | API | PostgreSQL connection string |
| `DIRECT_URL` | Prisma CLI | Schema-owner connection used for migrations; keep separate from the API runtime role |
| `REDIS_URL` | API | Redis URL; required with TLS (`rediss://`) in production for cache and shared rate limits |
| `JWT_SECRET` | API | Access-token signing key (at least 32 characters) |
| `ACCESS_TOKEN_TTL` | API | Access-token lifetime (default `15m`) |
| `REFRESH_TOKEN_TTL_DAYS` | API | Sliding refresh-token lifetime in days (default `7`) |
| `REFRESH_TOKEN_ABSOLUTE_TTL_DAYS` | API | Absolute ceiling for a token family, sign-in to forced re-login (default `30`; must be ≥ `REFRESH_TOKEN_TTL_DAYS`) |
| `CORS_ORIGIN` | API | Allowed frontend origins, comma-separated; also used by the Origin check |
| `TRUST_PROXY` | API | Number of proxies in front of the API (2 in production: Vercel and Render) |
| `GLOBAL_RATE_LIMIT_MAX` | API | Maximum requests per IP per rate-limit window (default `300`) |
| `NODE_ENV`, `PORT` | API | Runtime settings |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Seed script | First admin account |
The client needs no build-time variables. It calls `/api` on its own origin, and `client/vercel.json` rewrites those calls to the Render URL.

All API variables are validated at startup. The app refuses to start if configuration is missing or invalid.

---

## 17. Future improvements

In priority order:

1. **Session management:** an active-sessions page, "sign out everywhere", revoking all sessions on password change, and a custom domain with `__Host-` cookie prefixes.
2. **Notifications:** email and in-app updates on status changes, sent through a queue using the outbox pattern.
3. **Conversation:** comments between customer and staff on each request, with internal-only staff notes.
4. **SLAs:** due dates by priority, overdue views and escalation.
5. **Staff management:** deactivate and reactivate accounts; password resets; teams with shared queues (for example Network and Hardware) that agents pick work from; optional auto-assignment by category and workload. Access checks move from roles to permissions (for example `request:assign`).
6. **Attachments:** direct-to-storage uploads with pre-signed URLs and virus scanning.
7. **Observability:** metrics, tracing (OpenTelemetry), error tracking and alerts.
8. **Quality gates:** end-to-end tests (Playwright), load tests (k6) against the numbers in section 4, and dependency and container scanning in CI.

---

## 18. Implementation decisions (gap resolutions)

These fill gaps or ambiguities found while building. They were chosen for safety
and recorded here so the document stays in sync with the code.

- **Health endpoints** are `/api/health` (liveness) and `/api/ready`
  (readiness), both outside `/api/v1`.
- **Status-change check order** is: scope (404) → version (409
  `VERSION_CONFLICT`) → policy (409 `INVALID_STATUS_TRANSITION`). A caller
  learns nothing about a request outside their scope.
- **Assigning a finalized request** (`CLOSED` or `CANCELLED`) returns 409
  `REQUEST_FINALIZED`.
- **Re-assigning the current assignee** returns 200 with no new event and no
  version change (a no-op).
- **Origin check**: a state-changing request whose `Origin` is present and not
  allowed is rejected with 403 `FORBIDDEN_ORIGIN`. A missing `Origin` is
  accepted.
- **`replaced_by_id`** uses `onDelete: SetNull`, so expired refresh tokens can be
  cleaned up without breaking the rotation chain.
- **Sorting** always adds `id` as a final tie-breaker. The `request_priority`
  enum is declared `LOW, MEDIUM, HIGH, URGENT` so it sorts low→high.
- **Password length** is limited to 72 **bytes** (bcrypt's input limit),
  measured in bytes, not characters.
- **Express 5** makes `req.query` read-only, so validated input is stored in
  `res.locals` rather than mutating `req`.
- **Cookies** are always `Secure` outside local development. Tests read
  `Set-Cookie` and send the `Cookie` header back themselves.

### Additional engineering choices
- **Password hashing uses `bcryptjs`** (pure JS) rather than native `bcrypt`, to
  avoid node-gyp build failures in CI. Same algorithm, same cost factor (12).
- **Module format is CommonJS.** The Prisma 7 client is generated with the
  `prisma-client` generator (`moduleFormat = "cjs"`) into `src/generated/prisma`,
  using the `@prisma/adapter-pg` driver adapter required by Prisma 7.
- **Local Postgres uses host port 5544** (see `docker-compose.yml`) to avoid
  colliding with a host Postgres commonly bound to 5432.
- **Event integrity** is enforced by a single `CHECK` constraint on
  `request_events` that validates the fields required for each `event_type`.

---

*AI tool usage during development is described separately in [`AI_USAGE.md`](./AI_USAGE.md). The course-to-project coverage matrix is [`REQUIREMENTS_TRACEABILITY.md`](./REQUIREMENTS_TRACEABILITY.md).*
