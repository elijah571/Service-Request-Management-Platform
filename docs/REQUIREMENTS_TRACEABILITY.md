# Requirements and course concept traceability

This matrix separates product behavior from engineering practices. References
to tests name evidence in this repository; deployment checks that need live
credentials or a running external service are identified as operational work.

## Product requirements

| ID | Requirement | Implementation | Verification |
|---|---|---|---|
| P1 | Register and sign in as a customer; no public admin registration | `POST /auth/register`, login, email verification; server assigns `CUSTOMER` | `server/tests/integration/auth.test.ts` |
| P2 | Customers see only their own requests | `scopeFor` applied in request reads and writes | `requests.crud.test.ts`, `requests.lifecycle.test.ts` |
| P3 | Staff see assigned work; admins manage all work | `AGENT` assignment scope and admin route guards | `requests.crud.test.ts`, `users.test.ts` |
| P4 | Create, list, search, filter, sort and paginate requests | Strict Zod request schemas and scoped service queries | `requests.crud.test.ts` |
| P5 | Assignment and allowed status workflow | Policy matrix, optimistic version, transactional event write | `requests.policy.test.ts`, `requests.lifecycle.test.ts` |
| P6 | Customer progress timeline and audit history | Append-only `request_events`, included on detail | `requests.lifecycle.test.ts` |
| P7 | Role-scoped dashboard with zero counts | Grouped status counts, scope per user role | `dashboard.test.ts` |
| P8 | Maintain request categories | Lookup table, migration preserves existing enum values, admin create/activate controls | `GET/POST /api/v1/categories`, `PATCH /api/v1/categories/:id`; OpenAPI and API collection |
| P9 | Web experience for each role | React SPA pages for auth, requests, dashboards, team and account | Client build; focused RTL tests under `client/src` |
| P10 | In-app notifications on request activity | `modules/notifications`; emitted on new request (admins), assignment (agent) and status/note changes (customer); bell + badge and a notifications page in the SPA | `server/tests/integration/notifications.test.ts`, `client/src/components/NotificationBell.test.tsx` |

## Permission matrix

| Action | Customer | Agent | Admin |
|---|---:|---:|---:|
| Register a customer account | Yes | No | No |
| Read own request | Yes | No, unless assigned | Yes |
| Create a request | Yes | No | No |
| Read assigned request | No | Yes | Yes |
| Assign or reassign a request | No | No | Yes |
| Change status | Owner transitions only | Assigned work transitions | Allowed admin transitions |
| List/create staff | No | No | Yes |
| Create/update request categories | No | No | Yes |
| Include inactive categories | No | No | Yes |

Every access decision is enforced by the API. Client route guards only shape
navigation and do not grant permission.

## Non-functional requirements and course concepts

| Concept | Project evidence | Limits / follow-up |
|---|---|---|
| Architecture and stack trade-offs | Modular monolith, responsibilities and alternatives in `ARCHITECTURE.md`; ADRs in `docs/decisions/` | Service extraction is measurement-driven future work |
| Relational modeling and integrity | Prisma schema, foreign keys, enums, indexes, migration SQL, transaction boundaries, ERD | Validate migrations against a fresh and upgraded database before release |
| Authentication and authorization | bcrypt, rotating refresh cookies, DB-loaded roles, route guards, scoped queries | Production secret rotation and SMTP credentials are environment operations |
| Validation and error handling | Strict Zod schemas, central error envelope, typed `AppError` and request size cap | API schema examples are maintained with the API |
| Search and performance | PostgreSQL trigram indexes, pagination, grouped dashboard, capacity estimates | Run `EXPLAIN ANALYZE` and load tests on representative production data |
| Testing | Unit policy tests, real-PostgreSQL integration/security/concurrency tests, client RTL tests, CI | CI status and fresh-clone operation must be observed for each release |
| Security in depth | Helmet, allowlisted CORS, Origin check, httpOnly Secure cookies, rate limits, body cap, hash-only reset/refresh tokens; CI npm audit gates | Penetration testing and container scanning are release tasks |
| Deployment | Docker Compose, GitHub Actions, Render and Vercel configuration, liveness/readiness | Live service URLs, backup restore and rollback evidence depend on deployment access |
| Scalability | Capacity assumptions and ordered scale-up plan in `ARCHITECTURE.md` and `ENGINEERING_CHALLENGES.md` | Redis, queues, replicas and microservices are not claimed as implemented |
| Observability and failure handling | Pino structured logs, request IDs, health/readiness and failure matrix | Metrics, tracing, alerting and restore drills require production operations |
| AI disclosure and communication | `AI_USAGE.md`, README, architecture, testing, ERD, API collection and this matrix | Author should review the disclosure for accuracy before submission |

## MoSCoW scope

| Priority | Scope |
|---|---|
| Must | Customer registration/login; role and ownership enforcement; request lifecycle; assignment; immutable event history; dashboard; validation/errors; tests; API and setup documentation |
| Should | Search/filter/sort/page; category maintenance; email verification and recovery; responsive role-specific SPA; CI and deploy configuration |
| Could | Notifications, comments, attachments, SLA timers, automated assignment, richer audit/reporting, Playwright and load testing |
| Won't in this version | Microservices, multi-tenancy, speculative AI triage, and infrastructure without measured need |

The course's operational submission items (reviewer credentials, live URLs,
fresh-clone walkthrough, backup restore, and release/rollback evidence) cannot
be inferred from source code. They are listed in the README and deployment
runbook as checks to complete against the chosen environment.
