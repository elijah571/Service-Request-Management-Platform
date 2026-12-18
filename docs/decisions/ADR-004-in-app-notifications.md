# ADR 004: In-app notifications

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

Customers, agents and admins need to know when a request they care about
changes — a new request to triage, an assignment, a status move or a note. The
platform already has SMTP wiring, but email is asynchronous, easy to miss, and
needs templates and deliverability handling. The app is a modular monolith.
The client used React Query when this decision was recorded and has since
migrated to Redux Toolkit Query.

## Decision

Add a first-party **in-app** notification channel:

- A `notifications` table addressed to a recipient (`user_id`), with a
  `notification_type`, a **denormalised** `message` (rendered without joins), an
  optional `request_id` for deep-linking, and `read_at`.
- The `notifications` module exposes a user-scoped feed (`GET /notifications`,
  with `unreadCount` in `meta`), a lightweight `GET /notifications/unread-count`
  for the badge, and `PATCH /notifications/read` (`{ ids }` or `{ all: true }`).
- Notifications are **emitted from the request module after the triggering
  transaction commits**, and emission never throws into the request path: a
  notification failure must not roll back or 500 the action that caused it.
- The actor is never notified of their own action. A status change carrying a
  note is surfaced as a single `NOTE_ADDED` notification rather than also
  emitting `STATUS_CHANGED`, to avoid double-notifying for one action.
- The SPA shows a bell with an unread badge that **polls** the count on a modest
  interval, plus a full notifications page.

## Consequences

- No realtime transport (WebSocket/SSE) is introduced; the badge is eventually
  consistent within the poll interval (~30s). This is acceptable for the domain
  and keeps the monolith simple to operate.
- Emission is best-effort and outside the request's transaction, so a broker/DB
  blip can drop a notification. The append-only `request_events` timeline remains
  the source of truth; notifications are a convenience layer.
- An email channel can be added later by reusing the same event emitters, without
  changing the request module.
- Fan-out for `NEW_REQUEST` is one row per admin; at the current admin count this
  is trivial. If the admin population grows large this would move to a background
  job.
