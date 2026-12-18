import { Prisma } from "../../generated/prisma/client";

// Shared include: current customer and assignee basics for list/detail.
export const requestInclude = {
  customer: { select: { id: true, name: true, email: true } },
  assignee: { select: { id: true, name: true, email: true } },
  category: { select: { id: true, name: true } },
} satisfies Prisma.ServiceRequestInclude;

export const eventInclude = {
  actor: { select: { id: true, name: true } },
  fromAssignee: { select: { id: true, name: true } },
  toAssignee: { select: { id: true, name: true } },
} satisfies Prisma.RequestEventInclude;

type RequestWithRelations = Prisma.ServiceRequestGetPayload<{
  include: typeof requestInclude;
}>;
type EventWithRelations = Prisma.RequestEventGetPayload<{
  include: typeof eventInclude;
}>;

// Human-facing reference, e.g. SR-00042.
export function formatReference(referenceNo: number): string {
  return `SR-${String(referenceNo).padStart(5, "0")}`;
}

export function serializeRequest(r: RequestWithRelations) {
  return {
    id: r.id,
    referenceNo: r.referenceNo,
    reference: formatReference(r.referenceNo),
    title: r.title,
    description: r.description,
    categoryId: r.category.id,
    category: r.category.name,
    priority: r.priority,
    status: r.status,
    version: r.version,
    customer: r.customer,
    assignee: r.assignee,
    latestNote: r.latestNote ?? null,
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function serializeEvent(e: EventWithRelations) {
  return {
    id: e.id,
    type: e.type,
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    fromAssignee: e.fromAssignee,
    toAssignee: e.toAssignee,
    actor: e.actor,
    note: e.note,
    createdAt: e.createdAt.toISOString(),
  };
}
