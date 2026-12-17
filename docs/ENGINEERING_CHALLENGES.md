# Additional Engineering Challenges

This note answers the four design questions from the course using the system
that is currently implemented. The architecture document remains the detailed
source for implementation choices and operational risks.

## 1. Security

Authentication establishes the user from a signed access cookie; an explicit
public-route allowlist is the only exception to the global `/api/v1` auth guard.
Role and ownership decisions never come from request data. Protected API routes verify
identity, admin functions check role, and request services apply a database
scope for customer ownership or agent assignment before reading or changing a
request. Zod schemas whitelist accepted fields. Passwords are bcrypt-hashed,
refresh tokens are stored as hashes and rotated, and state-changing browser
requests are checked against the configured Origin. Rate limits protect
authentication routes and a global API limit shares counters through Redis.
Redis also caches short-lived scoped request lists, dashboards, and categories.
Database constraints and transactions backstop the application rules. Integration tests exercise cross-customer access, role
boundaries, token rotation and concurrent updates. See
[`TESTING.md`](./TESTING.md) for the cases and
[`ARCHITECTURE.md`](./ARCHITECTURE.md) for the security design.

## 2. Scalability: 100,000 users and thousands of requests per day

The recorded estimate assumes 100,000 registered users, 10,000 daily active
users, 5,000 new requests per day and a 10× peak factor. That is roughly 30
reads and 3 writes per second at peak under the assumptions in
[`ARCHITECTURE.md`](./ARCHITECTURE.md#4-assumptions-and-capacity-estimates).
The first version uses a stateless API, PostgreSQL, indexed scoped queries,
bounded pagination and grouped dashboard counts. It can add API instances
behind the host load balancer. Before increasing capacity, measure p95 latency,
database connections and query plans. Then tune indexes and pooling; add a read
replica for read pressure, and a queue with an outbox for slow or retryable side effects. Archive
old records if table size or retention needs justify it. Split a module into a
service only when independent scaling or ownership pays for the operational
cost. These are scale-up steps, not infrastructure claimed as already
implemented.

## 3. Engineering decisions and trade-offs

| Decision | Alternative | Reason | Accepted trade-off |
|---|---|---|---|
| Modular monolith | Microservices | One deployable is easier to understand and operate while keeping clear module boundaries | Modules scale together until measurements justify extraction |
| PostgreSQL + Prisma | Document database or hand-written SQL everywhere | Relationships, constraints and transactions fit request ownership and audit history | Complex queries may need carefully reviewed SQL |
| Short-lived access JWT + rotating httpOnly refresh cookie | Server-side sessions or browser storage | Cookies keep credentials out of JavaScript; stateless access checks support multiple API instances | Refresh revocation and rotation need persistent state and concurrency handling |
| Enum workflow + append-only events | Free-text status without history | Invalid states are constrained and each change has an actor and timestamp | New states require a coordinated schema and UI change |
| Optimistic version checks | Pessimistic locks or last-write-wins | Concurrent edits fail clearly without holding long locks | Clients must handle `409 VERSION_CONFLICT` and reload |
| Offset pagination | Cursor pagination | Page numbers work well for the current lists and filters | Deep pages become more expensive; switch if usage warrants it |

## 4. Production readiness

| Risk | Current mitigation | Follow-up for a production service |
|---|---|---|
| Unauthorized data access | Global auth guard with explicit public-route allowlist, role guards, query-scoped reads/writes, production Origin checks and permission tests | Repeat penetration and access review before launch |
| Database outage or bad migration | Readiness endpoint, migration history and managed PostgreSQL deployment | Verify automated backups and restore drills; use expand-and-contract migrations |
| Slow queries or connection exhaustion | Query indexes, pagination and a shared database client | Monitor pool saturation and p95 query/API latency; tune limits from load tests |
| Silent application failures | Structured request logs, request IDs and health/readiness checks | Add error tracking, metrics, alert thresholds and on-call ownership |
| Lost notification or other side effect | No external notification side effect is currently required | Add a transactional outbox and retrying worker when notifications are introduced |
| Credential or personal-data exposure | HTTPS-only production API, secure cookies, CSP, exact CORS, short-lived Redis cache, DML-only Compose DB role and log redaction | Rotate secrets, restrict Redis/log access and set retention policies |
| Deployment regression | CI checks and documented migration/deploy configuration | Use staging, deployment health gates and a tested rollback procedure |

Production database backups and restore objectives, alerting thresholds, load-test results and a
rollback drill need environment-specific values and operational evidence; they
are not asserted by this repository alone. The target deployment and known
risks are documented in [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Scope decisions

The course explicitly advises finishing the requested product and its quality
evidence before adding speculative features. Accordingly, notifications,
comments, attachments, SLA automation, queues, replicas and service
extraction remain future work unless product requirements or measurements call
for them. See the architecture document's future improvements section.
