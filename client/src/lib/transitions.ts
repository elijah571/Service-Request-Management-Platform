import type { Role, RequestStatus } from "../api/types";

export type ActionKey =
  | "START"
  | "RESUME"
  | "HOLD"
  | "RESOLVE"
  | "REOPEN"
  | "CLOSE"
  | "CANCEL";

export interface ActionDef {
  key: ActionKey;
  label: string;
  status: RequestStatus;
  icon: string; // lucide icon name
  toast: string;
  danger?: boolean;
}

export const ACTIONS: Record<ActionKey, ActionDef> = {
  START: { key: "START", label: "Start work", status: "IN_PROGRESS", icon: "play", toast: "Work started" },
  RESUME: { key: "RESUME", label: "Resume work", status: "IN_PROGRESS", icon: "play", toast: "Work resumed" },
  HOLD: { key: "HOLD", label: "Put on hold", status: "ON_HOLD", icon: "pause", toast: "Put on hold" },
  RESOLVE: { key: "RESOLVE", label: "Mark resolved", status: "RESOLVED", icon: "circle-check", toast: "Marked resolved" },
  REOPEN: { key: "REOPEN", label: "Reopen request", status: "IN_PROGRESS", icon: "rotate-ccw", toast: "Request reopened" },
  CLOSE: { key: "CLOSE", label: "Close request", status: "CLOSED", icon: "check", toast: "Request closed" },
  CANCEL: { key: "CANCEL", label: "Cancel request", status: "CANCELLED", icon: "x", toast: "Request cancelled", danger: true },
};

// Mirrors the server policy (ARCHITECTURE §8.2 / prompt §12.3). The API remains
// the authority; this only decides which buttons to show.
const MATRIX: Record<Role, Partial<Record<RequestStatus, ActionKey[]>>> = {
  ADMIN: {
    OPEN: ["START", "HOLD", "RESOLVE", "CANCEL"],
    IN_PROGRESS: ["HOLD", "RESOLVE", "CANCEL"],
    ON_HOLD: ["RESUME", "CANCEL"],
    RESOLVED: ["REOPEN", "CLOSE"],
  },
  AGENT: {
    OPEN: ["START", "HOLD", "RESOLVE"],
    IN_PROGRESS: ["HOLD", "RESOLVE"],
    ON_HOLD: ["RESUME"],
  },
  CUSTOMER: {
    OPEN: ["CANCEL"],
    RESOLVED: ["REOPEN", "CLOSE"],
  },
};

export function allowedActions(role: Role, status: RequestStatus): ActionDef[] {
  return (MATRIX[role][status] ?? []).map((k) => ACTIONS[k]);
}
