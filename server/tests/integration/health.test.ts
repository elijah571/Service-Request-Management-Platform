import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { createAndLogin } from "../helpers/auth";

const app = buildApp();

afterAll(async () => {
  await prisma.$disconnect();
});

describe("health endpoints", () => {
  it("GET /api/health reports ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: "ok" } });
  });

  it("GET /api/ready reports ready when the database answers", async () => {
    const res = await request(app).get("/api/ready");
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("ready");
  });

  it("unknown routes return the standard 404 error shape", async () => {
    const session = await createAndLogin(app, {
      email: "health-unknown-route@example.com",
    });
    const res = await request(app)
      .get("/api/v1/does-not-exist")
      .set("Cookie", session.cookie);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
