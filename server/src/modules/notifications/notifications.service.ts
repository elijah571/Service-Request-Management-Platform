import { prisma } from "../../lib/prisma";
import { logger } from "../../lib/logger";
import type { NotificationType, RequestStatus } from "../../generated/prisma/client";
import { pageMeta, toSkipTake } from "../../utils/pagination";
import { formatReference } from "../requests/requests.serialize";
import type { ListNotificationsQuery, MarkReadInput } from "./notifications.schemas";

interface NotificationRow {
  id: string;
  type: NotificationType;
  message: string;
  requestId: string | null;
  readAt: Date | null;
  createdAt: Date;
}

function serializeNotification(n: NotificationRow) {
  return {
    id: n.id,
    type: n.type,
    message: n.message,
    requestId: n.requestId,
    read: n.readAt !== null,
    createdAt: n.createdAt.toISOString(),
  };
}

// --- Reads ----------------------------------------------------------------

export async function listNotifications(userId: string, query: ListNotificationsQuery) {
  const where = { userId, ...(query.unread ? { readAt: null } : {}) };
  const { skip, take } = toSkipTake(query);
  const [rows, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return {
    items: rows.map(serializeNotification),
    meta: { ...pageMeta(total, query), unreadCount },
  };
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

// --- Writes (user-initiated) ----------------------------------------------

// Marks read, always scoped to the owner so one user can't touch another's feed.
export async function markRead(userId: string, input: MarkReadInput): Promise<{ updated: number }> {
  const where =
    "all" in input
      ? { userId, readAt: null }
      : { userId, id: { in: input.ids }, readAt: null };
  const result = await prisma.notification.updateMany({ where, data: { readAt: new Date() } });
  return { updated: result.count };
}

// --- Emit (event-driven) --------------------------------------------------
// The minimal request shape the notifiers need. Callers pass the loaded request.
export interface NotifiableRequest {
  id: string;
  referenceNo: number;
  title: string;
  customerId: string;
  assigneeId: string | null;
}

interface NotifyEntry {
  userId: string;
  type: NotificationType;
  message: string;
  requestId: string;
}

const STATUS_LABEL: Record<RequestStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
};

// Keep the denormalised message within the column width (VARCHAR 255).
function clip(text: string, max = 180): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Writes notifications. Deliberately swallows errors: a failed notification must
 * never roll back or 500 the action that triggered it. Called after the main
 * transaction has committed, so the data it references already exists.
 */
async function emit(entries: NotifyEntry[]): Promise<void> {
  if (entries.length === 0) return;
  try {
    await prisma.notification.createMany({ data: entries });
  } catch (err) {
    logger.error({ err, count: entries.length }, "Failed to write notifications");
  }
}

// A new request needs triage: tell every active admin.
export async function notifyNewRequest(request: NotifiableRequest): Promise<void> {
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", deletedAt: null },
    select: { id: true },
  });
  const ref = formatReference(request.referenceNo);
  await emit(
    admins.map((a) => ({
      userId: a.id,
      type: "NEW_REQUEST" as const,
      message: `New request ${ref}: ${clip(request.title)}`,
      requestId: request.id,
    })),
  );
}

// Assignment changed: tell the new assignee, and the removed one on reassignment.
export async function notifyAssignment(args: {
  request: NotifiableRequest;
  previousAssigneeId: string | null;
  newAssigneeId: string | null;
  actorId: string;
}): Promise<void> {
  const { request, previousAssigneeId, newAssigneeId, actorId } = args;
  const ref = formatReference(request.referenceNo);
  const entries: NotifyEntry[] = [];
  if (newAssigneeId && newAssigneeId !== actorId) {
    entries.push({
      userId: newAssigneeId,
      type: "REQUEST_ASSIGNED",
      message: `You were assigned ${ref}: ${clip(request.title)}`,
      requestId: request.id,
    });
  }
  if (previousAssigneeId && previousAssigneeId !== newAssigneeId && previousAssigneeId !== actorId) {
    entries.push({
      userId: previousAssigneeId,
      type: "REQUEST_ASSIGNED",
      message: `You were unassigned from ${ref}`,
      requestId: request.id,
    });
  }
  await emit(entries);
}

// Status changed: tell the customer and the assignee, minus whoever did it. If a
// note came with the change, surface it as a NOTE_ADDED instead of STATUS_CHANGED.
export async function notifyStatusChange(args: {
  request: NotifiableRequest;
  toStatus: RequestStatus;
  note?: string | null;
  actorId: string;
}): Promise<void> {
  const { request, toStatus, note, actorId } = args;
  const ref = formatReference(request.referenceNo);
  const recipients = new Set<string>([request.customerId]);
  if (request.assigneeId) recipients.add(request.assigneeId);
  recipients.delete(actorId); // never notify someone about their own action

  const type: NotificationType = note ? "NOTE_ADDED" : "STATUS_CHANGED";
  const message = note
    ? `New note on ${ref} (${STATUS_LABEL[toStatus]})`
    : `${ref} is now ${STATUS_LABEL[toStatus]}`;

  await emit([...recipients].map((userId) => ({ userId, type, message, requestId: request.id })));
}
