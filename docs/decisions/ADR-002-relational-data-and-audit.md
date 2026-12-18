# ADR 002: Store requests and audit history in PostgreSQL

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Requests relate to customers, staff, categories, and a history that must remain
consistent with current state. Concurrent updates and duplicate submissions
must have explicit behavior.

## Decision

Use PostgreSQL through Prisma. Keep current request state in
`service_requests` and append-only changes in `request_events`. Write state and
event in one transaction, enforce relationships and event shape in the
database, and use version checks plus idempotency keys for races and retries.
Categories are a lookup table so administrators can manage them without a
schema migration.

## Consequences

Relational constraints, transactions, and grouped queries are available with
typed data access. PostgreSQL-specific indexes and triggers are maintained in
SQL migrations. Deep pagination or very high read volume may require a later
query strategy based on measurement.
