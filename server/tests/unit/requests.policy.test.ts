import { describe, expect, it } from "vitest";
import {
  canTransition,
  allowedTransitions,
  isFinalized,
  scopeFor,
} from "../../src/modules/requests/requests.policy";
import type {
  RequestStatus,
  UserRole,
} from "../../src/generated/prisma/client";

const STATUSES: RequestStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
];
const ROLES: UserRole[] = ["ADMIN", "AGENT", "CUSTOMER"];

// The single source of truth for the matrix test, mirroring ARCHITECTURE.md §8.2.
const EXPECTED: Record<UserRole, Partial<Record<RequestStatus, RequestStatus[]>>> =
  {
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

describe("requests.policy transitions", () => {
  it("matches the transition table for every role/from/to triple", () => {
    for (const role of ROLES) {
      for (const from of STATUSES) {
        for (const to of STATUSES) {
          const expected = (EXPECTED[role][from] ?? []).includes(to);
          expect(
            canTransition(role, from, to),
            `${role} ${from} -> ${to}`,
          ).toBe(expected);
        }
      }
    }
  });

  it("never allows transitions out of final states", () => {
    for (const role of ROLES) {
      for (const to of STATUSES) {
        expect(canTransition(role, "CLOSED", to)).toBe(false);
        expect(canTransition(role, "CANCELLED", to)).toBe(false);
      }
    }
  });

  it("agents cannot cancel", () => {
    expect(canTransition("AGENT", "OPEN", "CANCELLED")).toBe(false);
    expect(canTransition("AGENT", "IN_PROGRESS", "CANCELLED")).toBe(false);
  });

  it("only the customer/admin can confirm or reopen a resolved request", () => {
    expect(canTransition("CUSTOMER", "RESOLVED", "CLOSED")).toBe(true);
    expect(canTransition("CUSTOMER", "RESOLVED", "IN_PROGRESS")).toBe(true);
    expect(canTransition("AGENT", "RESOLVED", "CLOSED")).toBe(false);
  });

  it("allowedTransitions returns an empty list for unknown from-states", () => {
    expect(allowedTransitions("AGENT", "CLOSED")).toEqual([]);
  });

  it("isFinalized flags CLOSED and CANCELLED only", () => {
    expect(isFinalized("CLOSED")).toBe(true);
    expect(isFinalized("CANCELLED")).toBe(true);
    expect(isFinalized("OPEN")).toBe(false);
    expect(isFinalized("RESOLVED")).toBe(false);
  });
});

describe("requests.policy scopeFor", () => {
  it("admins have no filter", () => {
    expect(scopeFor({ id: "a", role: "ADMIN" })).toEqual({});
  });
  it("agents are filtered to their assigned requests", () => {
    expect(scopeFor({ id: "ag", role: "AGENT" })).toEqual({ assigneeId: "ag" });
  });
  it("customers are filtered to their own requests", () => {
    expect(scopeFor({ id: "c", role: "CUSTOMER" })).toEqual({ customerId: "c" });
  });
});
