# ADR 001: Use a modular monolith

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The assessment needs a customer-facing SPA and a request-management API, built
and operated by a small team. It needs transactional updates across a request
and its audit event.

## Decision

Use one Express 5 and TypeScript API, organized by domain module, with one
PostgreSQL database and a React SPA. Controllers handle HTTP, services enforce
business rules and persistence, and policy functions hold pure access/workflow
rules.

## Consequences

The project has one deployable backend, simple local startup, and database
transactions across domain changes. Modules scale and deploy together. Extract
a service only when ownership or measured load justifies distributed-system
costs. NestJS is not used; Express is the selected HTTP framework.
