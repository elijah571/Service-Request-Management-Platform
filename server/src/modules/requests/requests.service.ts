import { prisma } from "../../lib/prisma";
import { Prisma } from "../../generated/prisma/client";
import type { RequestStatus } from "../../generated/prisma/client";
import { AppError } from "../../utils/AppError";
import { toSkipTake, pageMeta } from "../../utils/pagination";
import type { AuthUser } from "../../middleware/authenticate";
import { canTransition, isFinalized, scopeFor } from "./requests.policy";
import {
  requestInclude,
  eventInclude,
  serializeRequest,
  serializeEvent,
} from "./requests.serialize";
import type {
  CreateRequestInput,
  ListRequestsQuery,
  ChangeStatusInput,
  ChangeAssigneeInput,
} from "./requests.schemas";

// --- Create (idempotent) --------------------------------------------------
export async function createRequest(args: {
  user: AuthUser;
  input: CreateRequestInput;
  idempotencyKey?: string;
}): Promise<{ request: ReturnType<typeof serializeRequest>; replayed: boolean }> {
  const { user, input, idempotencyKey } = args;

  // Idempotent replay: a matching (customer, key) returns the original request.
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(user.id, idempotencyKey);
    if (existing) return { request: serializeRequest(existing), replayed: true };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const request = await tx.serviceRequest.create({
        data: {
          title: input.title,
          description: input.description,
          category: input.category,
          priority: input.priority,
          status: "OPEN",
          customerId: user.id,
          idempotencyKey: idempotencyKey ?? null,
        },
        include: requestInclude,
      });
      // Creation event, written in the same transaction as the request.
      await tx.requestEvent.create({
        data: {
          requestId: request.id,
          actorId: user.id,
          type: "CREATED",
          toStatus: "OPEN",
        },
      });
      return request;
    });
    return { request: serializeRequest(created), replayed: false };
  } catch (err) {
    // Concurrent duplicate: the unique (customer, key) lost the race → replay.
    if (
      idempotencyKey &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existing = await findByIdempotencyKey(user.id, idempotencyKey);
      if (existing) return { request: serializeRequest(existing), replayed: true };
    }
    throw err;
  }
}

async function findByIdempotencyKey(customerId: string, key: string) {
  return prisma.serviceRequest.findUnique({
    where: { customerId_idempotencyKey: { customerId, idempotencyKey: key } },
    include: requestInclude,
  });
}

// --- List / search / filter / sort / paginate -----------------------------
export async function listRequests(args: {
  user: AuthUser;
  query: ListRequestsQuery;
}) {
  const { user, query } = args;

  const filters: Prisma.ServiceRequestWhereInput[] = [];
  if (query.q) {
    filters.push({
      OR: [
        { title: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }
  if (query.status) filters.push({ status: { in: query.status } });
  if (query.priority) filters.push({ priority: query.priority });
  if (query.category) filters.push({ category: query.category });
  if (query.assigneeId) {
    filters.push(
      query.assigneeId === "unassigned"
        ? { assigneeId: null }
        : { assigneeId: query.assigneeId },
    );
  }

  // Scope is always ANDed with user filters so a filter can never widen access.
  const where: Prisma.ServiceRequestWhereInput = {
    AND: [scopeFor(user), ...filters],
  };

  const { skip, take } = toSkipTake(query);
  const orderBy: Prisma.ServiceRequestOrderByWithRelationInput[] = [
    { [query.sortBy]: query.sortOrder },
    { id: query.sortOrder }, // stable tie-breaker
  ];

  const [rows, total] = await Promise.all([
    prisma.serviceRequest.findMany({ where, include: requestInclude, orderBy, skip, take }),
    prisma.serviceRequest.count({ where }),
  ]);

  return {
    items: rows.map(serializeRequest),
    meta: pageMeta(total, query),
  };
}

// --- Detail with timeline -------------------------------------------------
export async function getRequestDetail(args: { user: AuthUser; id: string }) {
  const request = await loadScoped(args.user, args.id);

  const events = await prisma.requestEvent.findMany({
    where: { requestId: request.id },
    include: eventInclude,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  return {
    ...serializeRequest(request),
    // `events` is the field name the client contract expects (ServiceRequestDetail).
    events: events.map(serializeEvent),
  };
}

// --- Change status --------------------------------------------------------
export async function changeStatus(args: {
  user: AuthUser;
  id: string;
  input: ChangeStatusInput;
}) {
  const { user, input } = args;
  // Order: scope (404) → version (409) → policy (409).
  const request = await loadScoped(user, args.id);

  if (request.version !== input.version) throw AppError.versionConflict();

  if (!canTransition(user.role, request.status, input.status)) {
    throw AppError.invalidTransition();
  }

  const data = buildStatusUpdate(request.status, input.status);

  await prisma.$transaction(async (tx) => {
    // Atomic guard on version: exactly one concurrent writer wins.
    const updated = await tx.serviceRequest.updateMany({
      where: { id: request.id, version: input.version },
      // Keep latestNote (for list sub-lines) in sync when a note is given.
      data: { ...data, version: { increment: 1 }, ...(input.note ? { latestNote: input.note } : {}) },
    });
    if (updated.count === 0) throw AppError.versionConflict();

    // Status change and its event share one transaction; if the event insert
    // fails, the status change rolls back.
    await tx.requestEvent.create({
      data: {
        requestId: request.id,
        actorId: user.id,
        type: "STATUS_CHANGED",
        fromStatus: request.status,
        toStatus: input.status,
        note: input.note ?? null,
      },
    });
  });

  return reload(request.id);
}

function buildStatusUpdate(
  from: RequestStatus,
  to: RequestStatus,
): Prisma.ServiceRequestUpdateManyMutationInput {
  const data: Prisma.ServiceRequestUpdateManyMutationInput = { status: to };
  if (to === "RESOLVED") {
    data.resolvedAt = new Date();
  } else if (from === "RESOLVED" && to === "IN_PROGRESS") {
    // Reopened: clear the resolved timestamp.
    data.resolvedAt = null;
  }
  return data;
}

// --- Change assignee (admin only) -----------------------------------------
export async function changeAssignee(args: {
  user: AuthUser;
  id: string;
  input: ChangeAssigneeInput;
}) {
  const { user, input } = args;
  // Order: scope (404) → version (409) → no-op (200) → finalized (409) →
  // invalid assignee (400).
  const request = await loadScoped(user, args.id);

  if (request.version !== input.version) throw AppError.versionConflict();

  // No-op: assigning the current assignee again changes nothing.
  if ((request.assigneeId ?? null) === (input.assigneeId ?? null)) {
    return reload(request.id);
  }

  if (isFinalized(request.status)) throw AppError.requestFinalized();

  if (input.assigneeId !== null) {
    const assignee = await prisma.user.findUnique({
      where: { id: input.assigneeId },
      select: { role: true },
    });
    if (!assignee || assignee.role === "CUSTOMER") {
      throw AppError.invalidAssignee();
    }
  }

  await prisma.$transaction(async (tx) => {
    const updated = await tx.serviceRequest.updateMany({
      where: { id: request.id, version: input.version },
      data: { assigneeId: input.assigneeId, version: { increment: 1 } },
    });
    if (updated.count === 0) throw AppError.versionConflict();

    await tx.requestEvent.create({
      data: {
        requestId: request.id,
        actorId: user.id,
        type: "ASSIGNMENT_CHANGED",
        fromAssigneeId: request.assigneeId,
        toAssigneeId: input.assigneeId,
      },
    });
  });

  return reload(request.id);
}

// --- Helpers --------------------------------------------------------------
// Loads a request within the caller's scope, or 404 (never 403) if outside it.
async function loadScoped(user: AuthUser, id: string) {
  const request = await prisma.serviceRequest.findFirst({
    where: { AND: [scopeFor(user), { id }] },
    include: requestInclude,
  });
  if (!request) throw AppError.notFound("Service request not found");
  return request;
}

async function reload(id: string) {
  const request = await prisma.serviceRequest.findUniqueOrThrow({
    where: { id },
    include: requestInclude,
  });
  return serializeRequest(request);
}
