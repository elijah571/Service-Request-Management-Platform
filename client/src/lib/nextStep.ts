import { format } from "date-fns";
import type { Role, ServiceRequest } from "../api/types";
import { firstName } from "./format";

export interface NextStep {
  lead: string;
  bold?: string;
  tail?: string;
}

function shortDate(iso: string): string {
  return format(new Date(iso), "d MMM");
}

// The "Next: …" line shown on the request detail header (prompt §12.2).
export function nextStepLine(req: ServiceRequest, role: Role): NextStep {
  const assignee = req.assignee ? firstName(req.assignee.name) : null;
  const customer = firstName(req.customer.name);

  switch (req.status) {
    case "OPEN":
      if (!req.assignee) {
        if (role === "ADMIN") return { lead: "Next:", bold: "assign an engineer" };
        return { lead: "Next:", tail: "an engineer is assigned" };
      }
      if (role === "AGENT") return { lead: "Next:", bold: "you", tail: "start work" };
      return { lead: "Next:", bold: assignee!, tail: "starts work" };
    case "IN_PROGRESS":
      if (role === "AGENT")
        return { lead: "Next:", bold: "you", tail: "resolve it or post an update" };
      if (role === "CUSTOMER")
        return { lead: "Next:", bold: assignee ?? "an engineer", tail: "fixes it" };
      return { lead: "Next:", bold: assignee ?? "an engineer", tail: "resolves it" };
    case "ON_HOLD":
      if (role === "AGENT")
        return { lead: "Next:", bold: "you", tail: "resume when unblocked" };
      return { lead: "Paused:", tail: "see the latest note" };
    case "RESOLVED":
      if (role === "CUSTOMER")
        return { lead: "Next:", bold: "you", tail: "confirm the fix" };
      return { lead: "Next:", bold: customer, tail: "confirms the fix" };
    case "CLOSED":
      return { lead: "Done:", tail: `closed on ${shortDate(req.updatedAt)}` };
    case "CANCELLED":
      return { lead: "Cancelled", tail: `on ${shortDate(req.updatedAt)}` };
  }
}

export interface WhatNext {
  text: string;
  emphasize: boolean; // Resolved → bold + underline (the only emphasised one)
}

// The "What happens next" column on the customer list (prompt §12.2).
export function whatHappensNext(req: ServiceRequest): WhatNext {
  const assignee = req.assignee ? firstName(req.assignee.name) : null;
  switch (req.status) {
    case "OPEN":
      return {
        text: assignee ? `${assignee} will start soon` : "Waiting for an engineer",
        emphasize: false,
      };
    case "IN_PROGRESS":
      return { text: `${assignee ?? "An engineer"} is working on it`, emphasize: false };
    case "ON_HOLD":
      return { text: "Paused: see the latest note", emphasize: false };
    case "RESOLVED":
      return { text: "Confirm the fix", emphasize: true };
    case "CLOSED":
      return { text: "Done", emphasize: false };
    case "CANCELLED":
      return { text: "Cancelled", emphasize: false };
  }
}
