import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { categoryId, resetDatabase } from "../helpers/db";
import { createAndLogin, type Session } from "../helpers/auth";
import { createRequest } from "../helpers/requests";

const app = buildApp();

let customerA: Session;
let customerB: Session;
let agent1: Session;
let admin: Session;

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

describe("POST /api/v1/requests", () => {
  it("lets a customer submit a request starting at OPEN", async () => {
    const res = await request(app)
      .post("/api/v1/requests")
      .set("Cookie", customerA.cookie)
      .send({
        title: "Laptop won't boot",
        description: "Black screen after the latest update.",
        categoryId: await categoryId("HARDWARE"),
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: "OPEN",
      priority: "MEDIUM",
      version: 1,
      reference: "SR-00001",
    });
    expect(res.body.data.customer.id).toBe(customerA.user.id);
    expect(res.body.data.assignee).toBeNull();
  });

  it("records a CREATED event in the timeline", async () => {
    const created = await createRequest(app, customerA);
    const detail = await request(app)
      .get(`/api/v1/requests/${created.id}`)
      .set("Cookie", customerA.cookie);
    expect(detail.body.data.events).toHaveLength(1);
    expect(detail.body.data.events[0]).toMatchObject({
      type: "CREATED",
      toStatus: "OPEN",
    });
  });

  it("forbids agents and admins from creating requests", async () => {
    for (const session of [agent1, admin]) {
      const res = await request(app)
        .post("/api/v1/requests")
        .set("Cookie", session.cookie)
        .send({ title: "x", description: "y", categoryId: await categoryId("OTHER") });
      expect(res.status).toBe(403);
    }
  });

  it("validates the body and rejects unknown fields", async () => {
    const missing = await request(app)
      .post("/api/v1/requests")
      .set("Cookie", customerA.cookie)
      .send({ description: "no title", categoryId: await categoryId("OTHER") });
    expect(missing.status).toBe(400);

    const unknown = await request(app)
      .post("/api/v1/requests")
      .set("Cookie", customerA.cookie)
      .send({
        title: "t",
        description: "d",
        categoryId: await categoryId("OTHER"),
        status: "RESOLVED",
      });
    expect(unknown.status).toBe(400);
  });

  describe("idempotency", () => {
    it("replays the original request for a repeated Idempotency-Key", async () => {
      const key = randomUUID();
      const body = {
        title: "Monitor flicker",
        description: "Screen flickers intermittently.",
        categoryId: await categoryId("HARDWARE"),
      };

      const first = await request(app)
        .post("/api/v1/requests")
        .set("Cookie", customerA.cookie)
        .set("Idempotency-Key", key)
        .send(body);
      const second = await request(app)
        .post("/api/v1/requests")
        .set("Cookie", customerA.cookie)
        .set("Idempotency-Key", key)
        .send(body);

      expect(first.status).toBe(201);
      expect(second.status).toBe(200);
      expect(second.body.data.id).toBe(first.body.data.id);
      expect(await prisma.serviceRequest.count()).toBe(1);
    });

    it("creates exactly one row for concurrent duplicates", async () => {
      const key = randomUUID();
      const otherCategoryId = await categoryId("OTHER");
      const send = () =>
        request(app)
          .post("/api/v1/requests")
          .set("Cookie", customerA.cookie)
          .set("Idempotency-Key", key)
          .send({ title: "Dup", description: "Concurrent", categoryId: otherCategoryId });

      const results = await Promise.all([send(), send(), send()]);
      const ok = results.filter((r) => r.status === 201 || r.status === 200);
      expect(ok).toHaveLength(3);
      const ids = new Set(results.map((r) => r.body.data.id));
      expect(ids.size).toBe(1);
      expect(await prisma.serviceRequest.count()).toBe(1);
    });

    it("rejects a non-UUID Idempotency-Key", async () => {
      const res = await request(app)
        .post("/api/v1/requests")
        .set("Cookie", customerA.cookie)
        .set("Idempotency-Key", "not-a-uuid")
        .send({ title: "t", description: "d", categoryId: await categoryId("OTHER") });
      expect(res.status).toBe(400);
    });
  });
});

describe("GET /api/v1/requests (scoping)", () => {
  it("customer A cannot see customer B's request in list or detail", async () => {
    const reqB = await createRequest(app, customerB);

    const list = await request(app)
      .get("/api/v1/requests")
      .set("Cookie", customerA.cookie);
    expect(list.body.data).toHaveLength(0);
    expect(list.body.meta.total).toBe(0);

    const detail = await request(app)
      .get(`/api/v1/requests/${reqB.id}`)
      .set("Cookie", customerA.cookie);
    expect(detail.status).toBe(404);
    expect(detail.body.error.code).toBe("NOT_FOUND");
  });

  it("an agent sees only assigned requests, even with an assignee filter", async () => {
    const reqA = await createRequest(app, customerA);
    // Unassigned initially → agent sees nothing.
    let list = await request(app)
      .get("/api/v1/requests")
      .set("Cookie", agent1.cookie);
    expect(list.body.data).toHaveLength(0);

    // Assign to agent1 → now visible.
    await request(app)
      .patch(`/api/v1/requests/${reqA.id}/assignee`)
      .set("Cookie", admin.cookie)
      .send({ assigneeId: agent1.user.id, version: reqA.version });

    list = await request(app).get("/api/v1/requests").set("Cookie", agent1.cookie);
    expect(list.body.data).toHaveLength(1);

    // Trying to widen via ?assigneeId=unassigned cannot escape the scope.
    const widen = await request(app)
      .get("/api/v1/requests?assigneeId=unassigned")
      .set("Cookie", agent1.cookie);
    expect(widen.body.data).toHaveLength(0);
  });

  it("an admin sees all requests", async () => {
    await createRequest(app, customerA);
    await createRequest(app, customerB);
    const list = await request(app)
      .get("/api/v1/requests")
      .set("Cookie", admin.cookie);
    expect(list.body.meta.total).toBe(2);
  });

  it("supports search, status filter, sorting and pagination", async () => {
    await createRequest(app, customerA, { title: "Network outage downtown" });
    await createRequest(app, customerA, { title: "Printer jam" });

    const search = await request(app)
      .get("/api/v1/requests?q=network")
      .set("Cookie", customerA.cookie);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.data[0].title).toMatch(/Network/);

    const paged = await request(app)
      .get("/api/v1/requests?pageSize=1&page=1&sortBy=createdAt&sortOrder=asc")
      .set("Cookie", customerA.cookie);
    expect(paged.body.data).toHaveLength(1);
    expect(paged.body.meta).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
  });
});
