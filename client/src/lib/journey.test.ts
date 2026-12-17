import { describe, it, expect } from "vitest";
import { buildStays, journeyView, stayDurationLabel } from "./journey";
import type { RequestEvent, RequestStatus } from "../api/types";

const MIN = 60000;
const actor = { id: "a", name: "Aisha Bello", role: "AGENT" as const };

function ev(type: RequestEvent["type"], at: number, toStatus?: RequestStatus): RequestEvent {
  return { id: `${at}`, type, actor, fromStatus: null, toStatus: toStatus ?? null, fromAssignee: null, toAssignee: null, note: null, createdAt: new Date(at).toISOString() };
}

describe("buildStays", () => {
  const t0 = 1_700_000_000_000;
  const events = [
    ev("CREATED", t0),
    ev("STATUS_CHANGED", t0 + 7 * MIN, "IN_PROGRESS"),
    ev("STATUS_CHANGED", t0 + (7 + 138) * MIN, "ON_HOLD"),
    ev("STATUS_CHANGED", t0 + (7 + 138 + 1405) * MIN, "IN_PROGRESS"),
    ev("STATUS_CHANGED", t0 + (7 + 138 + 1405 + 57) * MIN, "RESOLVED"),
  ];
  const now = t0 + (7 + 138 + 1405 + 57 + 300) * MIN;

  it("creates one stay per status span in order", () => {
    const stays = buildStays(events, "RESOLVED", now);
    expect(stays.map((s) => s.status)).toEqual(["OPEN", "IN_PROGRESS", "ON_HOLD", "IN_PROGRESS", "RESOLVED"]);
  });

  it("computes durations and marks the current (non-final) stay", () => {
    const stays = buildStays(events, "RESOLVED", now);
    expect(stayDurationLabel(stays[0]!)).toBe("7 min");
    expect(stayDurationLabel(stays[1]!)).toBe("2 h 18 min");
    expect(stayDurationLabel(stays[2]!)).toBe("23 h 25 min");
    expect(stays[4]!.isCurrent).toBe(true);
    expect(stayDurationLabel(stays[4]!)).toBe("5 h, now");
  });

  it("does not mark a current stay for finalised requests", () => {
    const closed = [...events, ev("STATUS_CHANGED", now, "CLOSED")];
    const stays = buildStays(closed, "CLOSED", now + 10 * MIN);
    expect(stays[stays.length - 1]!.isCurrent).toBe(false);
  });

  it("finds the longest stay", () => {
    const stays = buildStays(events, "RESOLVED", now);
    const { longestIndex } = journeyView(stays);
    expect(stays[longestIndex]!.status).toBe("ON_HOLD");
  });
});

describe("journeyView collapsing", () => {
  it("collapses the earliest stays when there are more than 6", () => {
    const t0 = 1_700_000_000_000;
    const statuses: RequestStatus[] = ["IN_PROGRESS", "ON_HOLD", "IN_PROGRESS", "ON_HOLD", "IN_PROGRESS", "ON_HOLD", "RESOLVED"];
    const events = [ev("CREATED", t0), ...statuses.map((s, i) => ev("STATUS_CHANGED", t0 + (i + 1) * MIN, s))];
    const stays = buildStays(events, "RESOLVED", t0 + 100 * MIN);
    expect(stays).toHaveLength(8);
    const view = journeyView(stays);
    expect(view.collapsed).toBe(3);
    expect(view.stays).toHaveLength(5);
  });
});
