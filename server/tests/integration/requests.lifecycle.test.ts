import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { resetDatabase } from "../helpers/db";
import { createAndLogin, type Session } from "../helpers/auth";
import { createRequest } from "../helpers/requests";
import * as requestsService from "../../src/modules/requests/requests.service";
import type { AuthUser } from "../../src/middleware/authenticate";

const app = buildApp();

let customerA: Session;
let customerB: Session;
let agent1: Session;
let agent2: Session;
let admin: Session;

const patchStatus = (id: string, session: Session, body: object) =>
  request(app)
    .patch(`/api/v1/requests/${id}/status`)
    .set("Cookie", session.cookie)
    .send(body);

const patchAssignee = (id: string, session: Session, body: object) =>
  request(app)
    .patch(`/api/v1/requests/${id}/assignee`)
    .set("Cookie", session.cookie)
    .send(body);

const detailAs = (id: string, session: Session) =>
  request(app).get(`/api/v1/requests/${id}`).set("Cookie", session.cookie);

beforeEach(async () => {
  await resetDatabase();
  customerA = await createAndLogin(app, { email: "a@example.com", role: "CUSTOMER" });
  customerB = await createAndLogin(app, { email: "b@example.com", role: "CUSTOMER" });
  agent1 = await createAndLogin(app, { email: "agent1@koonage.test", role: "AGENT" });
  agent2 = await createAndLogin(app, { email: "agent2@koonage.test", role: "AGENT" });
  admin = await createAndLogin(app, { email: "admin@koonage.test", role: "ADMIN" });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("PATCH /:id/status", () => {
  it("lets an assigned agent progress the request and records the event", async () => {
    const req = await createRequest(app, customerA);
    await patchAssignee(req.id, admin, { assigneeId: agent1.user.id, version: 1 });

    const res = await patchStatus(req.id, agent1, { status: "IN_PROGRESS", version: 2 });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("IN_PROGRESS");
    expect(res.body.data.version).toBe(3);

    const detail = await detailAs(req.id, agent1);
    const types = detail.body.data.timeline.map((e: { type: string }) => e.type);
    expect(types).toEqual(["CREATED", "ASSIGNMENT_CHANGED", "STATUS_CHANGED"]);
  });

  it("rejects a transition not allowed for the role", async () => {
    const req = await createRequest(app, customerA);
    // A customer cannot start work.
    const res = await patchStatus(req.id, customerA, { status: "IN_PROGRESS", version: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("lets the owner cancel an OPEN request", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchStatus(req.id, customerA, { status: "CANCELLED", version: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CANCELLED");
  });

  it("returns 409 VERSION_CONFLICT for a stale version", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchStatus(req.id, customerA, { status: "CANCELLED", version: 99 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("VERSION_CONFLICT");
  });

  it("checks scope before version and policy (foreign request is 404)", async () => {
    const reqA = await createRequest(app, customerA);
    // customer B, wrong version, invalid transition — still 404, not 409.
    const res = await patchStatus(reqA.id, customerB, { status: "IN_PROGRESS", version: 99 });
    expect(res.status).toBe(404);
  });

  it("sets resolvedAt on RESOLVED and clears it on reopen", async () => {
    const req = await createRequest(app, customerA);
    await patchStatus(req.id, admin, { status: "RESOLVED", version: 1 });
    let detail = await detailAs(req.id, admin);
    expect(detail.body.data.resolvedAt).not.toBeNull();

    // Owner reopens.
    await patchStatus(req.id, customerA, { status: "IN_PROGRESS", version: 2 });
    detail = await detailAs(req.id, admin);
    expect(detail.body.data.status).toBe("IN_PROGRESS");
    expect(detail.body.data.resolvedAt).toBeNull();
  });

  it("refuses any transition out of a final state", async () => {
    const req = await createRequest(app, customerA);
    await patchStatus(req.id, customerA, { status: "CANCELLED", version: 1 });
    const res = await patchStatus(req.id, admin, { status: "IN_PROGRESS", version: 2 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("allows exactly one of two concurrent same-version updates", async () => {
    const req = await createRequest(app, customerA);
    const [a, b] = await Promise.all([
      patchStatus(req.id, admin, { status: "IN_PROGRESS", version: 1 }),
      patchStatus(req.id, admin, { status: "ON_HOLD", version: 1 }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const conflict = [a, b].find((r) => r.status === 409)!;
    expect(conflict.body.error.code).toBe("VERSION_CONFLICT");
  });

  it("rolls back the status change if the event insert fails", async () => {
    const req = await createRequest(app, customerA);
    const user: AuthUser = {
      id: customerA.user.id,
      email: customerA.user.email,
      name: customerA.user.name,
      role: "CUSTOMER",
      emailVerified: true,
      mustChangePassword: false,
      createdAt: new Date(),
    };
    // A note over 500 chars violates the event column; the whole tx must roll back.
    await expect(
      requestsService.changeStatus({
        user,
        id: req.id,
        input: { status: "CANCELLED", version: 1, note: "x".repeat(600) },
      }),
    ).rejects.toThrow();

    const row = await prisma.serviceRequest.findUniqueOrThrow({ where: { id: req.id } });
    expect(row.status).toBe("OPEN");
    expect(row.version).toBe(1);
    const eventCount = await prisma.requestEvent.count({ where: { requestId: req.id } });
    expect(eventCount).toBe(1); // only CREATED
  });
});

describe("PATCH /:id/assignee", () => {
  it("assigns an agent, records the event and grants access", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchAssignee(req.id, admin, { assigneeId: agent1.user.id, version: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data.assignee.id).toBe(agent1.user.id);
    expect(res.body.data.version).toBe(2);

    expect((await detailAs(req.id, agent1)).status).toBe(200);
  });

  it("moves access on reassignment (old agent loses it, new one gains it)", async () => {
    const req = await createRequest(app, customerA);
    await patchAssignee(req.id, admin, { assigneeId: agent1.user.id, version: 1 });
    await patchAssignee(req.id, admin, { assigneeId: agent2.user.id, version: 2 });

    expect((await detailAs(req.id, agent1)).status).toBe(404);
    expect((await detailAs(req.id, agent2)).status).toBe(200);
  });

  it("can unassign", async () => {
    const req = await createRequest(app, customerA);
    await patchAssignee(req.id, admin, { assigneeId: agent1.user.id, version: 1 });
    const res = await patchAssignee(req.id, admin, { assigneeId: null, version: 2 });
    expect(res.status).toBe(200);
    expect(res.body.data.assignee).toBeNull();
  });

  it("rejects a non-staff assignee with INVALID_ASSIGNEE", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchAssignee(req.id, admin, {
      assigneeId: customerB.user.id,
      version: 1,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_ASSIGNEE");
  });

  it("rejects a non-existent assignee with INVALID_ASSIGNEE", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchAssignee(req.id, admin, {
      assigneeId: randomUUID(),
      version: 1,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_ASSIGNEE");
  });

  it("is a no-op when assigning the current assignee again", async () => {
    const req = await createRequest(app, customerA);
    await patchAssignee(req.id, admin, { assigneeId: agent1.user.id, version: 1 });
    const again = await patchAssignee(req.id, admin, {
      assigneeId: agent1.user.id,
      version: 2,
    });
    expect(again.status).toBe(200);
    expect(again.body.data.version).toBe(2); // unchanged

    const events = await prisma.requestEvent.count({
      where: { requestId: req.id, type: "ASSIGNMENT_CHANGED" },
    });
    expect(events).toBe(1); // no extra event
  });

  it("refuses to assign a finalized request with REQUEST_FINALIZED", async () => {
    const req = await createRequest(app, customerA);
    await patchStatus(req.id, customerA, { status: "CANCELLED", version: 1 });
    const res = await patchAssignee(req.id, admin, {
      assigneeId: agent1.user.id,
      version: 2,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("REQUEST_FINALIZED");
  });

  it("forbids a non-admin from assigning", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchAssignee(req.id, agent1, {
      assigneeId: agent1.user.id,
      version: 1,
    });
    expect(res.status).toBe(403);
  });

  it("returns 409 VERSION_CONFLICT for a stale version", async () => {
    const req = await createRequest(app, customerA);
    const res = await patchAssignee(req.id, admin, {
      assigneeId: agent1.user.id,
      version: 99,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("VERSION_CONFLICT");
  });
});
