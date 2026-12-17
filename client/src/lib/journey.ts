import type { RequestEvent, RequestStatus } from "../api/types";
import { formatDuration } from "./format";

export interface Stay {
  status: RequestStatus;
  startMs: number;
  endMs: number;
  durationMs: number;
  isCurrent: boolean;
}

const FINAL: RequestStatus[] = ["CLOSED", "CANCELLED"];

/**
 * Builds one stay per span the request spent in a status, in order. The CREATED
 * event opens an OPEN stay; each STATUS_CHANGED opens a new stay with its
 * toStatus. Assignment events do not create stays. The current stay runs to
 * `now` unless the request is finalised.
 */
export function buildStays(
  events: RequestEvent[],
  status: RequestStatus,
  now: number = Date.now(),
): Stay[] {
  const ordered = [...(Array.isArray(events) ? events : [])].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );

  const stays: Omit<Stay, "endMs" | "durationMs" | "isCurrent">[] = [];
  for (const ev of ordered) {
    if (ev.type === "CREATED") {
      stays.push({ status: "OPEN", startMs: Date.parse(ev.createdAt) });
    } else if (ev.type === "STATUS_CHANGED" && ev.toStatus) {
      stays.push({ status: ev.toStatus, startMs: Date.parse(ev.createdAt) });
    }
  }

  const isFinal = FINAL.includes(status);
  return stays.map((s, i) => {
    const isLast = i === stays.length - 1;
    const endMs = isLast
      ? isFinal
        ? s.startMs
        : now
      : stays[i + 1]!.startMs;
    return {
      ...s,
      endMs,
      durationMs: Math.max(0, endMs - s.startMs),
      isCurrent: isLast && !isFinal,
    };
  });
}

export interface JourneyView {
  collapsed: number; // number of earliest stays hidden ("+n earlier")
  stays: Stay[];
  longestIndex: number; // index (within visible stays) of the longest stay
}

// Collapses to the last 5 stays when there are more than 6 (prompt §12.1).
export function journeyView(stays: Stay[]): JourneyView {
  let collapsed = 0;
  let visible = stays;
  if (stays.length > 6) {
    collapsed = stays.length - 5;
    visible = stays.slice(-5);
  }
  let longestIndex = 0;
  visible.forEach((s, i) => {
    if (s.durationMs > (visible[longestIndex]?.durationMs ?? 0)) longestIndex = i;
  });
  return { collapsed, stays: visible, longestIndex };
}

export function stayDurationLabel(stay: Stay): string {
  return stay.isCurrent ? `${formatDuration(stay.durationMs)}, now` : formatDuration(stay.durationMs);
}

// Screen-reader sentence, e.g. "Open for 7 minutes, then In progress for 2 hours 18 minutes".
export function journeyA11yText(stays: Stay[]): string {
  const label: Record<RequestStatus, string> = {
    OPEN: "Open",
    IN_PROGRESS: "In progress",
    ON_HOLD: "On hold",
    RESOLVED: "Resolved",
    CLOSED: "Closed",
    CANCELLED: "Cancelled",
  };
  return stays
    .map((s, i) => `${i === 0 ? "" : "then "}${label[s.status]} for ${formatDuration(s.durationMs)}`)
    .join(", ");
}
