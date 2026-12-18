import { prisma } from "../../lib/prisma";
import type { RequestStatus } from "../../generated/prisma/client";
import type { AuthUser } from "../../middleware/authenticate";
import { scopeFor } from "../requests/requests.policy";
import { cacheGetOrSet } from "../../lib/redis";

const ALL_STATUSES: RequestStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
];

// Statuses that count as "pending" and "resolved" (ARCHITECTURE.md §8.3).
const PENDING: RequestStatus[] = ["OPEN", "IN_PROGRESS", "ON_HOLD"];

/**
 * Role-scoped counts for the dashboard. One grouped query drives the totals;
 * the admin-only "unassigned" figure is a second scoped count. Everything is
 * filtered by `scopeFor`, so agents see only their work and customers only
 * their own requests.
 */
export async function getSummary(user: AuthUser) {
  return cacheGetOrSet(
    { ns: "dashboard", id: `${user.id}:${user.role}` },
    5,
    () => getSummaryUncached(user),
  );
}

async function getSummaryUncached(user: AuthUser) {
  const scope = scopeFor(user);

  const grouped = await prisma.serviceRequest.groupBy({
    by: ["status"],
    where: scope,
    _count: { _all: true },
  });

  const byStatus = Object.fromEntries(
    ALL_STATUSES.map((s) => [s, 0]),
  ) as Record<RequestStatus, number>;
  for (const row of grouped) byStatus[row.status] = row._count._all;

  const total = ALL_STATUSES.reduce((sum, s) => sum + byStatus[s], 0);
  const pending = PENDING.reduce((sum, s) => sum + byStatus[s], 0);
  const resolved = byStatus.RESOLVED + byStatus.CLOSED;
  const cancelled = byStatus.CANCELLED;

  const summary: {
    total: number;
    pending: number;
    resolved: number;
    cancelled: number;
    byStatus: Record<RequestStatus, number>;
    unassigned?: number;
  } = { total, pending, resolved, cancelled, byStatus };

  // "Unassigned" is meaningful only for admins (pending work with no owner).
  if (user.role === "ADMIN") {
    summary.unassigned = await prisma.serviceRequest.count({
      where: { AND: [scope, { assigneeId: null, status: { in: PENDING } }] },
    });
  }

  return summary;
}
