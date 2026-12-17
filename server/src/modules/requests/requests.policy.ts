import type { Prisma } from "../../generated/prisma/client";
import type { RequestStatus, UserRole } from "../../generated/prisma/client";

// Pure functions only — no I/O. This module encodes the lifecycle rules and the
// ownership scope, so every rule is unit-testable in isolation.

export interface ScopeUser {
  id: string;
  role: UserRole;
}

// Allowed status transitions per role, stored as data (ARCHITECTURE.md §8.2).
// A move not present here is rejected. The scope filter runs first, so an agent
// can only reach their assigned requests and a customer only their own; this
// table then decides which move is permitted.
const TRANSITIONS: Record<
  UserRole,
  Partial<Record<RequestStatus, RequestStatus[]>>
> = {
  ADMIN: {
    OPEN: ["IN_PROGRESS", "ON_HOLD", "RESOLVED", "CANCELLED"],
    IN_PROGRESS: ["ON_HOLD", "RESOLVED", "CANCELLED"],
    ON_HOLD: ["IN_PROGRESS", "CANCELLED"],
    RESOLVED: ["IN_PROGRESS", "CLOSED"],
  },
  AGENT: {
    OPEN: ["IN_PROGRESS", "ON_HOLD", "RESOLVED"],
    IN_PROGRESS: ["ON_HOLD", "RESOLVED"],
    ON_HOLD: ["IN_PROGRESS"],
  },
  CUSTOMER: {
    OPEN: ["CANCELLED"],
    RESOLVED: ["IN_PROGRESS", "CLOSED"],
  },
};

export const FINAL_STATES: ReadonlySet<RequestStatus> = new Set([
  "CLOSED",
  "CANCELLED",
]);

export function isFinalized(status: RequestStatus): boolean {
  return FINAL_STATES.has(status);
}

export function allowedTransitions(
  role: UserRole,
  from: RequestStatus,
): RequestStatus[] {
  return TRANSITIONS[role][from] ?? [];
}

export function canTransition(
  role: UserRole,
  from: RequestStatus,
  to: RequestStatus,
): boolean {
  return allowedTransitions(role, from).includes(to);
}

/**
 * The ownership filter applied to every read and write of a service request.
 * Returning a Prisma `where` fragment (not running a query) keeps this pure.
 * The exhaustive switch means adding a role without a scope is a type error.
 */
export function scopeFor(user: ScopeUser): Prisma.ServiceRequestWhereInput {
  switch (user.role) {
    case "ADMIN":
      return {};
    case "AGENT":
      return { assigneeId: user.id };
    case "CUSTOMER":
      return { customerId: user.id };
    default: {
      const exhaustive: never = user.role;
      return exhaustive;
    }
  }
}
