import { describe, it, expect } from "vitest";
import { allowedActions } from "./transitions";
import type { Role, RequestStatus } from "../api/types";

const expected: Record<Role, Partial<Record<RequestStatus, string[]>>> = {
  ADMIN: {
    OPEN: ["Start work", "Put on hold", "Mark resolved", "Cancel request"],
    IN_PROGRESS: ["Put on hold", "Mark resolved", "Cancel request"],
    ON_HOLD: ["Resume work", "Cancel request"],
    RESOLVED: ["Reopen request", "Close request"],
  },
  AGENT: {
    OPEN: ["Start work", "Put on hold", "Mark resolved"],
    IN_PROGRESS: ["Put on hold", "Mark resolved"],
    ON_HOLD: ["Resume work"],
  },
  CUSTOMER: {
    OPEN: ["Cancel request"],
    RESOLVED: ["Reopen request", "Close request"],
  },
};

const ALL: RequestStatus[] = ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED", "CANCELLED"];
const ROLES: Role[] = ["ADMIN", "AGENT", "CUSTOMER"];

describe("allowedActions", () => {
  it("matches the action matrix for every role and status", () => {
    for (const role of ROLES) {
      for (const status of ALL) {
        const labels = allowedActions(role, status).map((a) => a.label);
        expect(labels, `${role} ${status}`).toEqual(expected[role][status] ?? []);
      }
    }
  });

  it("offers nothing from final states", () => {
    for (const role of ROLES) {
      expect(allowedActions(role, "CLOSED")).toEqual([]);
      expect(allowedActions(role, "CANCELLED")).toEqual([]);
    }
  });

  it("agents can never cancel", () => {
    for (const status of ALL) {
      expect(allowedActions("AGENT", status).some((a) => a.key === "CANCEL")).toBe(false);
    }
  });
});
