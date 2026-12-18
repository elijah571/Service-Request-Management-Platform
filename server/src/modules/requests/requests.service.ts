import { prisma } from "../../lib/prisma";
import { Prisma } from "../../generated/prisma/client";
import { createHash } from "node:crypto";
import { cacheGetOrSet, cacheInvalidateNamespace } from "../../lib/redis";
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
import * as notifications from "../notifications/notifications.service";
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
  // Hash the validated, normalized body so key reuse with different intent is
  // rejected consistently, including when two copies arrive at the same time.
  const idempotencyHash = idempotencyKey
    ? createHash("sha256").update(JSON.stringify(input)).digest("hex")
    : undefined;

  // Idempotent replay: a matching (customer, key) returns the original request.
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(user.id, idempotencyKey);
    if (existing) return replayOrReject(existing, idempotencyHash!);
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const category = await tx.requestCategory.findFirst({
        where: { id: input.categoryId, isActive: true },
        select: { id: true },
      });
      if (!category) throw AppError.notFound("Request category not found or inactive");

      const request = await tx.serviceRequest.create({
        data: {
          title: input.title,
          description: input.description,
          categoryId: category.id,
          priority: input.priority,
          status: "OPEN",
          customerId: user.id,
          idempotencyKey: idempotencyKey ?? null,
          idempotencyHash: idempotencyHash ?? null,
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
    await invalidateRequestCaches();
    // Fire-and-forget: a notification failure must not fail the request create.
    await notifications.notifyNewRequest(created);
    return { request: serializeRequest(created), replayed: false };
  } catch (err) {
    // Concurrent duplicate: the unique (customer, key) lost the race → replay.
    if (
      idempotencyKey &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existing = await findByIdempotencyKey(user.id, idempotencyKey);
      if (existing) return replayOrReject(existing, idempotencyHash!);
    }
    throw err;
  }
}

function replayOrReject(
  existing: NonNullable<Awaited<ReturnType<typeof findByIdempotencyKey>>>,
  hash: string,
) {
  if (existing.idempotencyHash && existing.idempotencyHash !== hash) {
    throw AppError.idempotencyKeyReused();
  }
  return { request: serializeRequest(existing), replayed: true as const };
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
  if (query.categoryId) filters.push({ categoryId: query.categoryId });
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
  const cacheId = createHash("sha256")
    .update(JSON.stringify({ userId: user.id, role: user.role, query }))
    .digest("hex");

  return cacheGetOrSet({ ns: "requests", id: `list:${cacheId}` }, 10, async () => {
    const orderBy: Prisma.ServiceRequestOrderByWithRelationInput[] = [
      { [query.sortBy]: query.sortOrder },
      { id: query.sortOrder }, // stable tie-breaker
    ];

    // Read page and total from one snapshot so concurrent inserts/updates cannot
    // make the response's pagination metadata disagree with its rows.
    const [rows, total] = await prisma.$transaction(
      [
        prisma.serviceRequest.findMany({ where, include: requestInclude, orderBy, skip, take }),
        prisma.serviceRequest.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

    return {
      items: rows.map(serializeRequest),
      meta: pageMeta(total, query),
    };
  });
}

// --- Detail with timeline -------------------------------------------------
export async function getRequestDetail(args: { user: AuthUser; id: string }) {
  const result = await prisma.$transaction(async (tx) => {
    const request = await tx.serviceRequest.findFirst({
      where: { AND: [scopeFor(args.user), { id: args.id }] },
      include: requestInclude,
    });
    if (!request) throw AppError.notFound("Service request not found");
    const events = await tx.requestEvent.findMany({
      where: { requestId: request.id },
      include: eventInclude,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return { request, events };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  return {
    ...serializeRequest(result.request),
    // The scope check and timeline load share one snapshot, preventing an
    // assignment change from racing an agent's detail read.
    events: result.events.map(serializeEvent),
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
      where: { AND: [scopeFor(user), { id: request.id, version: input.version, status: request.status }] },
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

  await invalidateRequestCaches();
  await notifications.notifyStatusChange({
    request,
    toStatus: input.status,
    note: input.note,
    actorId: user.id,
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
    const assignee = await prisma.user.findFirst({
      where: { id: input.assigneeId, deletedAt: null },
      select: { role: true },
    });
    if (!assignee || assignee.role === "CUSTOMER") {
      throw AppError.invalidAssignee();
    }
  }

  await prisma.$transaction(async (tx) => {
    const updated = await tx.serviceRequest.updateMany({
      where: { AND: [scopeFor(user), { id: request.id, version: input.version, status: request.status }] },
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

  await invalidateRequestCaches();
  await notifications.notifyAssignment({
    request,
    previousAssigneeId: request.assigneeId,
    newAssigneeId: input.assigneeId,
    actorId: user.id,
  });
  return reload(request.id);
}

async function invalidateRequestCaches() {
  await Promise.all([
    cacheInvalidateNamespace("requests"),
    cacheInvalidateNamespace("dashboard"),
  ]);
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
