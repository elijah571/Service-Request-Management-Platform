import type { RequestStatus, Priority, Category } from "../api/types";

interface StatusMeta {
  label: string;
  token: string; // CSS var suffix: --color-{token}, -bg, -text
}

export const STATUS_META: Record<RequestStatus, StatusMeta> = {
  OPEN: { label: "Open", token: "open" },
  IN_PROGRESS: { label: "In progress", token: "progress" },
  ON_HOLD: { label: "On hold", token: "hold" },
  RESOLVED: { label: "Resolved", token: "resolved" },
  CLOSED: { label: "Closed", token: "closed" },
  CANCELLED: { label: "Cancelled", token: "cancelled" },
};

// Workflow order for charts and ordering (never sorted by size).
export const STATUS_ORDER: RequestStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
];

export function statusColors(status: RequestStatus) {
  const t = STATUS_META[status].token;
  return {
    dot: `var(--color-${t})`,
    bg: `var(--color-${t}-bg)`,
    text: `var(--color-${t}-text)`,
  };
}

export const PRIORITY_META: Record<Priority, { label: string; level: number }> = {
  LOW: { label: "Low", level: 1 },
  MEDIUM: { label: "Medium", level: 2 },
  HIGH: { label: "High", level: 3 },
  URGENT: { label: "Urgent", level: 4 },
};

export const PRIORITY_ORDER: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export const CATEGORY_META: Record<Category, { label: string; icon: string }> = {
  NETWORK: { label: "Network", icon: "wifi" },
  HARDWARE: { label: "Hardware", icon: "printer" },
  SOFTWARE: { label: "Software", icon: "monitor" },
  ACCOUNT: { label: "Account", icon: "key-round" },
  BILLING: { label: "Billing", icon: "receipt" },
  OTHER: { label: "Other", icon: "circle-help" },
};

export const CATEGORY_ORDER: Category[] = [
  "HARDWARE",
  "SOFTWARE",
  "NETWORK",
  "ACCOUNT",
  "BILLING",
  "OTHER",
];
