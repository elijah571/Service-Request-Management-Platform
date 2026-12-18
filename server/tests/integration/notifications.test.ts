import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { resetDatabase } from "../helpers/db";
import { createAndLogin, type Session } from "../helpers/auth";
import { createRequest } from "../helpers/requests";

const app = buildApp();

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await prisma.$disconnect();
});

function feed(session: Session) {
  return request(app).get("/api/v1/notifications").set("Cookie", session.cookie);
}
function unread(session: Session) {
  return request(app).get("/api/v1/notifications/unread-count").set("Cookie", session.cookie);
}

describe("notifications", () => {
  it("notifies admins on a new request, the assignee, and the customer on status changes", async () => {
    const admin = await createAndLogin(app, { email: "admin@x.test", role: "ADMIN", name: "Ada" });
    const agent = await createAndLogin(app, { email: "agent@x.test", role: "AGENT", name: "Ade" });
    const customer = await createAndLogin(app, { email: "cust@x.test", role: "CUSTOMER", name: "Cus" });

    // New request → the admin is notified; the customer (actor) is not.
    const req = await createRequest(app, customer);
    const adminFeed = await feed(admin);
    expect(adminFeed.status).toBe(200);
    expect(adminFeed.body.meta.unreadCount).toBe(1);
    expect(adminFeed.body.data[0].type).toBe("NEW_REQUEST");
    expect(adminFeed.body.data[0].requestId).toBe(req.id);
    expect((await unread(customer)).body.data.count).toBe(0);

    // Assignment → the agent is notified.
    const assign = await request(app)
      .patch(`/api/v1/requests/${req.id}/assignee`)
      .set("Cookie", admin.cookie)
      .send({ assigneeId: agent.user.id, version: req.version });
    expect(assign.status).toBe(200);
    const agentFeed = await feed(agent);
    expect(agentFeed.body.data[0].type).toBe("REQUEST_ASSIGNED");
    expect((await unread(agent)).body.data.count).toBe(1);

    // Status change WITH a note → surfaced to the customer as NOTE_ADDED.
    const progress = await request(app)
      .patch(`/api/v1/requests/${req.id}/status`)
      .set("Cookie", agent.cookie)
      .send({ status: "IN_PROGRESS", note: "On it now", version: assign.body.data.version });
    expect(progress.status).toBe(200);
    const custFeed = await feed(customer);
    expect(custFeed.body.data[0].type).toBe("NOTE_ADDED");
    // The agent (actor) is not notified of their own change.
    expect((await unread(agent)).body.data.count).toBe(1);

    // Status change WITHOUT a note → STATUS_CHANGED.
    const resolved = await request(app)
      .patch(`/api/v1/requests/${req.id}/status`)
      .set("Cookie", agent.cookie)
      .send({ status: "RESOLVED", version: progress.body.data.version });
    expect(resolved.status).toBe(200);
    const custFeed2 = await feed(customer);
    expect(custFeed2.body.data[0].type).toBe("STATUS_CHANGED");
    expect(custFeed2.body.meta.unreadCount).toBe(2);
  });

  it("scopes the feed to its owner and marks notifications read", async () => {
    const admin = await createAndLogin(app, { email: "admin2@x.test", role: "ADMIN", name: "Ada" });
    const customer = await createAndLogin(app, { email: "cust2@x.test", role: "CUSTOMER", name: "Cus" });
    await createRequest(app, customer); // notifies the admin

    // The customer cannot see the admin's notification.
    expect((await feed(customer)).body.data).toHaveLength(0);
    expect((await feed(admin)).body.data).toHaveLength(1);

    // unread=true narrows the feed.
    const unreadOnly = await request(app)
      .get("/api/v1/notifications?unread=true")
      .set("Cookie", admin.cookie);
    expect(unreadOnly.body.data).toHaveLength(1);

    // Mark all read, scoped to the owner.
    const marked = await request(app)
      .patch("/api/v1/notifications/read")
      .set("Cookie", admin.cookie)
      .send({ all: true });
    expect(marked.status).toBe(200);
    expect(marked.body.data.updated).toBe(1);
    expect((await unread(admin)).body.data.count).toBe(0);
  });

  it("requires authentication", async () => {
    expect((await request(app).get("/api/v1/notifications")).status).toBe(401);
    expect((await request(app).get("/api/v1/notifications/unread-count")).status).toBe(401);
  });
});
