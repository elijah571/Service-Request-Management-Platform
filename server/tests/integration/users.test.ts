import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { resetDatabase } from "../helpers/db";
import { createAndLogin, createUser, type Session } from "../helpers/auth";

const app = buildApp();

let admin: Session;

beforeEach(async () => {
  await resetDatabase();
  await createUser({ email: "agent1@koonage.test", name: "Agent One", role: "AGENT" });
  await createUser({ email: "agent2@koonage.test", name: "Agent Two", role: "AGENT" });
  admin = await createAndLogin(app, {
    email: "admin@koonage.test",
    role: "ADMIN",
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/v1/users", () => {
  it("lists staff for an admin", async () => {
    const res = await request(app)
      .get("/api/v1/users")
      .set("Cookie", admin.cookie);
    expect(res.status).toBe(200);
    // two agents + the admin
    expect(res.body.data).toHaveLength(3);
    const roles = res.body.data.map((u: { role: string }) => u.role);
    expect(roles).not.toContain("CUSTOMER");
  });

  it("filters by role", async () => {
    const res = await request(app)
      .get("/api/v1/users?role=AGENT")
      .set("Cookie", admin.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.every((u: { role: string }) => u.role === "AGENT")).toBe(
      true,
    );
  });

  it("rejects an unknown role value", async () => {
    const res = await request(app)
      .get("/api/v1/users?role=CUSTOMER")
      .set("Cookie", admin.cookie);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("forbids a customer", async () => {
    const customer = await createAndLogin(app, {
      email: "cust@example.com",
      role: "CUSTOMER",
    });
    const res = await request(app)
      .get("/api/v1/users")
      .set("Cookie", customer.cookie);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("forbids an agent", async () => {
    const agent = await createAndLogin(app, {
      email: "agent-login@koonage.test",
      role: "AGENT",
    });
    const res = await request(app)
      .get("/api/v1/users")
      .set("Cookie", agent.cookie);
    expect(res.status).toBe(403);
  });

  it("requires authentication", async () => {
    const res = await request(app).get("/api/v1/users");
    expect(res.status).toBe(401);
  });
});

describe("POST /api/v1/users", () => {
  it("creates an agent", async () => {
    const res = await request(app)
      .post("/api/v1/users")
      .set("Cookie", admin.cookie)
      .send({
        name: "New Agent",
        email: "new.agent@koonage.test",
        password: "Password123!",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe("AGENT");
    expect(res.body.data.email).toBe("new.agent@koonage.test");
  });

  it("cannot create an admin (role field is rejected)", async () => {
    const res = await request(app)
      .post("/api/v1/users")
      .set("Cookie", admin.cookie)
      .send({
        name: "Sneaky",
        email: "sneaky@koonage.test",
        password: "Password123!",
        role: "ADMIN",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a duplicate email", async () => {
    const res = await request(app)
      .post("/api/v1/users")
      .set("Cookie", admin.cookie)
      .send({
        name: "Dup",
        email: "agent1@koonage.test",
        password: "Password123!",
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("forbids a customer from creating agents", async () => {
    const customer = await createAndLogin(app, {
      email: "cust2@example.com",
      role: "CUSTOMER",
    });
    const res = await request(app)
      .post("/api/v1/users")
      .set("Cookie", customer.cookie)
      .send({
        name: "X",
        email: "x@koonage.test",
        password: "Password123!",
      });
    expect(res.status).toBe(403);
  });
});
