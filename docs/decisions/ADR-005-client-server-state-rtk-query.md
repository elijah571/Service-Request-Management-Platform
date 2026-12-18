# ADR 005: Client server-state with Redux Toolkit Query

- **Status:** Accepted
- **Date:** 2026-12-18
- **Supersedes:** the initial TanStack Query (React Query) setup used in Phase 8.

## Context

The SPA talks to one same-origin REST API and needs cached, deduplicated reads
with loading/error states, polling (the notification badge), and automatic
refetching after mutations (create request, change status, assign, mark
notifications read). The app already has a hand-written fetch client
(`api/client.ts`) that owns the HTTP concerns: the `{ data } / { error }`
envelope, the single-flight 401 → refresh → retry, and session-expiry signalling.

The first frontend iteration used TanStack Query. As the surface grew (auth,
account, requests, dashboards, team, categories, notifications) we wanted one
place to declare cache keys and invalidation, a single store to inspect, and a
consistent, serialisable error shape.

## Decision

Use **Redux Toolkit Query** as the server-state layer, kept thin over the
existing fetch client:

- One `createApi` instance (`api/rtkApi.ts`) with `fakeBaseQuery`; each endpoint
  delegates to the existing `endpoints/*` functions, which call `client.ts`. The
  HTTP/refresh/envelope logic stays in one place and is reused by tests.
- Cache correctness via **tags** (`Request`, `Summary`, `Staff`, `Category`,
  `Notification`, `Session`): queries `providesTags`, mutations `invalidatesTags`,
  so writes refetch exactly the affected reads.
- Errors are normalised through `serializeApiError` into a plain `ApiErrorPayload`
  so what lands in the Redux store is serialisable and uniform.
- A single `configureStore` (`app/store.ts`) wires the api reducer + middleware;
  `Providers` mounts `<Provider store>`. Tests build a fresh store per case.

## Consequences

- One mental model for client data: tags describe relationships; invalidation is
  declarative rather than manual cache-busting.
- The fetch client remains the single source of truth for auth/refresh/envelope,
  so RTK Query adoption didn't fork that logic.
- `fakeBaseQuery` means we don't use RTK Query's `fetchBaseQuery`; the trade-off
  is we keep our own HTTP layer (which we want) instead of RTK Query's built-in
  request lifecycle.
- Redux Toolkit is now a client dependency. For this app its footprint is the
  RTK Query cache only (no large hand-written slices), which is a reasonable cost
  for the consistency it buys. If global UI state grows, slices can be added to
  the same store.
