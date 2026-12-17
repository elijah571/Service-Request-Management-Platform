import { describe, it, expect } from "vitest";
import { nextStepLine, whatHappensNext } from "./nextStep";
import type { ServiceRequest, Role } from "../api/types";

const base: ServiceRequest = {
  id: "r1", reference: "SR-00001", title: "t", description: "d",
  categoryId: "NETWORK", category: "NETWORK", priority: "HIGH", status: "OPEN", version: 1,
  customer: { id: "c", name: "Ngozi Okafor", role: "CUSTOMER" },
  assignee: null, latestNote: null, resolvedAt: null,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
};
const withAssignee = { ...base, assignee: { id: "a", name: "Aisha Bello", role: "AGENT" as const } };

describe("nextStepLine", () => {
  it("prompts the admin to assign an unassigned open request", () => {
    expect(nextStepLine(base, "ADMIN")).toMatchObject({ bold: "assign an engineer" });
  });
  it("tells the customer an engineer will be assigned", () => {
    expect(nextStepLine(base, "CUSTOMER")).toMatchObject({ tail: "an engineer is assigned" });
  });
  it("addresses the agent as 'you' when resolved awaits the customer", () => {
    const resolved = { ...withAssignee, status: "RESOLVED" as const };
    expect(nextStepLine(resolved, "CUSTOMER")).toMatchObject({ bold: "you", tail: "confirm the fix" });
    expect(nextStepLine(resolved, "AGENT")).toMatchObject({ bold: "Ngozi", tail: "confirms the fix" });
  });
  it("shows a paused line on hold", () => {
    const held = { ...withAssignee, status: "ON_HOLD" as const };
    expect(nextStepLine(held, "CUSTOMER").lead).toBe("Paused:");
    expect(nextStepLine(held, "AGENT")).toMatchObject({ bold: "you", tail: "resume when unblocked" });
  });
});

describe("whatHappensNext", () => {
  const cases: Array<[ServiceRequest["status"], string, boolean]> = [
    ["OPEN", "Waiting for an engineer", false],
    ["RESOLVED", "Confirm the fix", true],
    ["CLOSED", "Done", false],
    ["CANCELLED", "Cancelled", false],
  ];
  it.each(cases)("describes %s", (status, text, emphasize) => {
    const r = { ...base, status } as ServiceRequest;
    const out = whatHappensNext(r);
    expect(out.text).toBe(text);
    expect(out.emphasize).toBe(emphasize);
  });

  it("names the assignee while in progress", () => {
    const r = { ...withAssignee, status: "IN_PROGRESS" as const };
    expect(whatHappensNext(r).text).toBe("Aisha is working on it");
  });

  const _roles: Role[] = ["ADMIN", "AGENT", "CUSTOMER"];
  void _roles;
});
