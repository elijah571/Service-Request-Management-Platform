# ADR 003: Use short-lived access and rotating refresh cookies

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The browser SPA and API need secure sessions and horizontal API scaling. A
browser-readable token increases the impact of cross-site scripting, while
long-lived access credentials complicate revocation.

## Decision

Issue a short-lived signed access token and a rotating refresh token in
httpOnly, Secure, SameSite cookies. Store only refresh-token hashes and token
family relationships. Load role and account state from the database for each
protected request, and check Origin on state-changing requests.

## Consequences

Browser JavaScript cannot read session tokens and role changes take effect
immediately. Rotation/reuse detection requires persistent state; same-origin
proxying and client-side refresh coordination are required for reliable
browser behavior. Non-browser clients would need a separately designed
authentication contract.
