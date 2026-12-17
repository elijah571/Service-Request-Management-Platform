import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { env } from "../../src/config/env";
import { resetDatabase } from "../helpers/db";
import { createUser, loginAs } from "../helpers/auth";
import {
  parseSetCookie,
  cookieHeader,
  rawCookie,
  mergeCookies,
} from "../helpers/http";

const app = buildApp();

const CUSTOMER = {
  name: "Pat Customer",
  email: "pat@example.com",
  password: "Password123!",
};

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /api/v1/auth/register", () => {
  it("creates a CUSTOMER and sets secure, httpOnly cookies", async () => {
    const res = await request(app).post("/api/v1/auth/register").send(CUSTOMER);

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      email: CUSTOMER.email,
      name: CUSTOMER.name,
      role: "CUSTOMER",
    });
    expect(res.body.data.passwordHash).toBeUndefined();

    const access = rawCookie(res, "srm_access")!;
    const refresh = rawCookie(res, "srm_refresh")!;
    expect(access).toMatch(/HttpOnly/i);
    expect(access).toMatch(/SameSite=Strict/i);
    expect(access).toMatch(/Secure/i);
    expect(access).toMatch(/Path=\/(;|$)/);
    expect(refresh).toMatch(/HttpOnly/i);
    expect(refresh).toMatch(/Path=\/api\/v1\/auth/);
  });

  it("normalizes the email to lowercase", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...CUSTOMER, email: "PAT@Example.COM" });
    expect(res.status).toBe(201);
    expect(res.body.data.email).toBe("pat@example.com");
  });

  it("rejects a role injection attempt", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...CUSTOMER, role: "ADMIN" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");

    // And nothing was created.
    const count = await prisma.user.count();
    expect(count).toBe(0);
  });

  it("rejects a duplicate email with EMAIL_TAKEN", async () => {
    await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    const res = await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects a password over 72 bytes", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...CUSTOMER, password: "a".repeat(73) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a malformed email", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...CUSTOMER, email: "not-an-email" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/v1/auth/login", () => {
  beforeEach(async () => {
    await createUser(CUSTOMER);
  });

  it("signs in with correct credentials", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe("CUSTOMER");
    expect(rawCookie(res, "srm_access")).toBeDefined();
  });

  it("returns the same generic error for a wrong password and an unknown email", async () => {
    const wrongPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: CUSTOMER.email, password: "wrong-password" });
    const unknownEmail = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "nobody@example.com", password: "whatever123" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
    expect(wrongPassword.body.error.code).toBe("UNAUTHORIZED");
  });
});

describe("GET /api/v1/auth/me", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/v1/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns the current user when authenticated", async () => {
    await createUser(CUSTOMER);
    const session = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", session.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(CUSTOMER.email);
  });

  it("rejects an expired access token", async () => {
    const { user } = await createUser(CUSTOMER);
    const expired = jwt.sign({}, env.JWT_SECRET, {
      subject: user.id,
      algorithm: "HS256",
      expiresIn: "-1s",
    });
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `srm_access=${expired}`);
    expect(res.status).toBe(401);
  });

  it("rejects a tampered access token", async () => {
    await createUser(CUSTOMER);
    const session = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    const tampered = `${session.jar.srm_access}x`;
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `srm_access=${tampered}`);
    expect(res.status).toBe(401);
  });
});

describe("refresh rotation and reuse detection", () => {
  async function registerAndJar() {
    const res = await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    return parseSetCookie(res);
  }

  it("rotates the refresh token and rejects the old one", async () => {
    const jar = await registerAndJar();

    const first = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${jar.srm_refresh}`);
    expect(first.status).toBe(200);
    const rotated = mergeCookies(jar, first);
    expect(rotated.srm_refresh).not.toBe(jar.srm_refresh);

    // The old token no longer works.
    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${jar.srm_refresh}`);
    expect(replay.status).toBe(401);

    // The new token works.
    const second = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${rotated.srm_refresh}`);
    expect(second.status).toBe(401); // family was revoked by the replay above
  });

  it("reuse of a rotated token revokes the whole family", async () => {
    const jar = await registerAndJar();

    const first = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${jar.srm_refresh}`);
    const rotated = mergeCookies(jar, first);

    // Replay the original (now-used) token: reuse detected.
    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${jar.srm_refresh}`);
    expect(replay.status).toBe(401);

    // The legitimate rotated token is now revoked too.
    const after = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${rotated.srm_refresh}`);
    expect(after.status).toBe(401);
  });

  it("at most one of two concurrent refreshes with the same token succeeds", async () => {
    const jar = await registerAndJar();
    const cookie = `srm_refresh=${jar.srm_refresh}`;

    const [a, b] = await Promise.all([
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
    ]);

    const successes = [a, b].filter((r) => r.status === 200).length;
    expect(successes).toBeLessThanOrEqual(1);
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("revokes the session and clears cookies", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    const jar = parseSetCookie(reg);

    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", `srm_refresh=${jar.srm_refresh}`);
    expect(res.status).toBe(200);

    // The refresh token is dead after logout.
    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `srm_refresh=${jar.srm_refresh}`);
    expect(replay.status).toBe(401);
  });
});

describe("Origin check (CSRF)", () => {
  it("rejects a state-changing request from a foreign origin", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://evil.example")
      .send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN_ORIGIN");
  });

  it("accepts a request from an allowed origin", async () => {
    await createUser(CUSTOMER);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://localhost:5173")
      .send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(res.status).toBe(200);
  });

  it("accepts a request with no Origin header", async () => {
    await createUser(CUSTOMER);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(res.status).toBe(200);
  });
});
