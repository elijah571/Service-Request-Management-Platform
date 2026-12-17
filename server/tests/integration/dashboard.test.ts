import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { resetDatabase } from "../helpers/db";
import { createAndLogin, type Session } from "../helpers/auth";
import { createRequest } from "../helpers/requests";

const app = buildApp();

let customerA: Session;
let customerB: Session;
let agent1: Session;
let admin: Session;

const summaryFor = (session: Session) =>
  request(app).get("/api/v1/dashboard/summary").set("Cookie", session.cookie);

const assign = (id: string, assigneeId: string, version: number) =>
  request(app)
    .patch(`/api/v1/requests/${id}/assignee`)
    .set("Cookie", admin.cookie)
    .send({ assigneeId, version });

const setStatus = (id: string, session: Session, status: string, version: number) =>
  request(app)
    .patch(`/api/v1/requests/${id}/status`)
    .set("Cookie", session.cookie)
    .send({ status, version });

beforeEach(async () => {
  await resetDatabase();
  customerA = await createAndLogin(app, { email: "a@example.com", role: "CUSTOMER" });
  customerB = await createAndLogin(app, { email: "b@example.com", role: "CUSTOMER" });
  agent1 = await createAndLogin(app, { email: "agent1@koonage.test", role: "AGENT" });
  admin = await createAndLogin(app, { email: "admin@koonage.test", role: "ADMIN" });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/v1/dashboard/summary", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/v1/dashboard/summary");
    expect(res.status).toBe(401);
  });

  it("scopes counts to a customer's own requests", async () => {
    await createRequest(app, customerA);
    await createRequest(app, customerA);
    await createRequest(app, customerB);

    const res = await summaryFor(customerA);
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(2);
    expect(res.body.data.pending).toBe(2);
    expect(res.body.data.byStatus.OPEN).toBe(2);
    // Customers do not get the admin-only unassigned figure.
    expect(res.body.data.unassigned).toBeUndefined();
  });

  it("computes pending, resolved and cancelled per the definitions", async () => {
    const r1 = await createRequest(app, customerA); // OPEN -> pending
    const r2 = await createRequest(app, customerA); // -> RESOLVED
    const r3 = await createRequest(app, customerA); // -> CANCELLED

    await setStatus(r2.id, admin, "RESOLVED", 1);
    await setStatus(r3.id, customerA, "CANCELLED", 1);

    const res = await summaryFor(customerA);
    expect(res.body.data).toMatchObject({
      total: 3,
      pending: 1,
      resolved: 1,
      cancelled: 1,
    });
    expect(res.body.data.byStatus.RESOLVED).toBe(1);
    expect(res.body.data.byStatus.CANCELLED).toBe(1);
    // r1 is referenced to keep lints happy about the created value.
    expect(r1.status).toBe("OPEN");
  });

  it("gives admins totals across everyone plus an unassigned count", async () => {
    const r1 = await createRequest(app, customerA);
    await createRequest(app, customerB);
    // Assign one to an agent; the other stays unassigned.
    await assign(r1.id, agent1.user.id, 1);

    const res = await summaryFor(admin);
    expect(res.body.data.total).toBe(2);
    expect(res.body.data.unassigned).toBe(1);
  });

  it("scopes an agent to assigned requests", async () => {
    const r1 = await createRequest(app, customerA);
    await createRequest(app, customerB); // stays unassigned
    await assign(r1.id, agent1.user.id, 1);

    const res = await summaryFor(agent1);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.unassigned).toBeUndefined();
  });
});
