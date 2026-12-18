import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { env } from "../../src/config/env";
import { outbox } from "../../src/lib/email";
import { resetDatabase } from "../helpers/db";
import { createUser, createAndLogin, loginAs, latestCodeFor } from "../helpers/auth";
import { createRequest } from "../helpers/requests";
import { parseSetCookie, rawCookie, mergeCookies } from "../helpers/http";

const app = buildApp();
const CUSTOMER = { name: "Pat Customer", email: "pat@example.com", password: "Password123!" };

beforeEach(async () => {
  await resetDatabase();
  outbox.length = 0;
});
afterAll(async () => {
  await prisma.$disconnect();
});

async function registerAndVerify(creds = CUSTOMER) {
  await request(app).post("/api/v1/auth/register").send(creds);
  const code = latestCodeFor(creds.email)!;
  const res = await request(app).post("/api/v1/auth/email/verify").send({ email: creds.email, code });
  return { res, jar: parseSetCookie(res) };
}

describe("POST /api/v1/auth/register", () => {
  it("creates an unverified customer, emails a code, and sets no session", async () => {
    const res = await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ email: CUSTOMER.email, verificationRequired: true });
    expect(rawCookie(res, "srm_access")).toBeUndefined();

    const user = await prisma.user.findUnique({ where: { email: CUSTOMER.email } });
    expect(user?.emailVerified).toBe(false);
    expect(latestCodeFor(CUSTOMER.email)).toMatch(/^\d{6}$/);
  });

  it("rejects a role injection attempt", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ ...CUSTOMER, role: "ADMIN" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a duplicate email", async () => {
    await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    const res = await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects a password over 72 bytes and a malformed email", async () => {
    expect((await request(app).post("/api/v1/auth/register").send({ ...CUSTOMER, password: "a".repeat(73) })).status).toBe(400);
    expect((await request(app).post("/api/v1/auth/register").send({ ...CUSTOMER, email: "nope" })).status).toBe(400);
  });
});

describe("email verification", () => {
  it("rejects a wrong code with INVALID_CODE and an attempts count", async () => {
    await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    const res = await request(app).post("/api/v1/auth/email/verify").send({ email: CUSTOMER.email, code: "000000" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_CODE");
    expect(res.body.error.details.attemptsLeft).toBeTypeOf("number");
  });

  it("verifies with the correct code and signs the user in", async () => {
    const { res } = await registerAndVerify();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ email: CUSTOMER.email, role: "CUSTOMER", emailVerified: true });
    const access = rawCookie(res, "srm_access")!;
    expect(access).toMatch(/HttpOnly/i);
    expect(access).toMatch(/SameSite=Strict/i);
  });

  it("resend always returns 202", async () => {
    await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    const res = await request(app).post("/api/v1/auth/email/resend").send({ email: CUSTOMER.email });
    expect(res.status).toBe(202);
  });
});

describe("POST /api/v1/auth/login", () => {
  it("refuses an unverified account with EMAIL_NOT_VERIFIED", async () => {
    await request(app).post("/api/v1/auth/register").send(CUSTOMER);
    const res = await request(app).post("/api/v1/auth/login").send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("signs in a verified account", async () => {
    await createUser(CUSTOMER);
    const res = await request(app).post("/api/v1/auth/login").send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(res.status).toBe(200);
    expect(rawCookie(res, "srm_access")).toBeDefined();
  });

  it("returns the same generic error for a wrong password and an unknown email", async () => {
    await createUser(CUSTOMER);
    const a = await request(app).post("/api/v1/auth/login").send({ email: CUSTOMER.email, password: "wrong" });
    const b = await request(app).post("/api/v1/auth/login").send({ email: "nobody@example.com", password: "whatever1" });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
});

describe("GET /api/v1/auth/me and tokens", () => {
  it("requires authentication", async () => {
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
  });
  it("returns the current user when authenticated", async () => {
    await createUser(CUSTOMER);
    const s = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    const res = await request(app).get("/api/v1/auth/me").set("Cookie", s.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(CUSTOMER.email);
  });
  it("rejects expired and tampered access tokens", async () => {
    const { user } = await createUser(CUSTOMER);
    const expired = jwt.sign({}, env.JWT_SECRET, { subject: user.id, algorithm: "HS256", expiresIn: "-1s" });
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", `srm_access=${expired}`)).status).toBe(401);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", `srm_access=tampered.token.value`)).status).toBe(401);
  });
});

describe("refresh rotation and reuse detection", () => {
  async function jar() {
    await createUser(CUSTOMER);
    return (await loginAs(app, CUSTOMER.email, CUSTOMER.password)).jar;
  }
  it("rotates and rejects the replayed token (revoking the family)", async () => {
    const j = await jar();
    const first = await request(app).post("/api/v1/auth/refresh").set("Cookie", `srm_refresh=${j.srm_refresh}`);
    expect(first.status).toBe(200);
    const rotated = mergeCookies(j, first);
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", `srm_refresh=${j.srm_refresh}`)).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", `srm_refresh=${rotated.srm_refresh}`)).status).toBe(401);
  });
  it("allows at most one of two concurrent refreshes", async () => {
    const j = await jar();
    const cookie = `srm_refresh=${j.srm_refresh}`;
    const [a, b] = await Promise.all([
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
    ]);
    expect([a, b].filter((r) => r.status === 200).length).toBeLessThanOrEqual(1);
  });
  it("stops rotation once the family's absolute lifetime is reached and burns the family", async () => {
    await createUser(CUSTOMER);
    const j = (await loginAs(app, CUSTOMER.email, CUSTOMER.password)).jar;
    const user = await prisma.user.findUniqueOrThrow({ where: { email: CUSTOMER.email } });
    // Back-date the hard family ceiling into the past; the sliding token is still valid.
    await prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { familyExpiresAt: new Date(Date.now() - 1000) },
    });
    const res = await request(app).post("/api/v1/auth/refresh").set("Cookie", `srm_refresh=${j.srm_refresh}`);
    expect(res.status).toBe(401);
    // No active token survives: the family is revoked, forcing a fresh sign-in.
    expect(await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } })).toBe(0);
  });
  it("returns the same opaque message for every refresh failure (no token-state leak)", async () => {
    const unknown = await request(app).post("/api/v1/auth/refresh").set("Cookie", "srm_refresh=not-a-real-token");
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe("Invalid session");

    const j = await jar();
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `srm_refresh=${j.srm_refresh}`); // rotate
    const reuse = await request(app).post("/api/v1/auth/refresh").set("Cookie", `srm_refresh=${j.srm_refresh}`); // replay
    expect(reuse.status).toBe(401);
    // Reuse must be indistinguishable from an unknown token.
    expect(reuse.body.error.message).toBe(unknown.body.error.message);
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("revokes the session", async () => {
    await createUser(CUSTOMER);
    const s = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    expect((await request(app).post("/api/v1/auth/logout").set("Cookie", s.cookie)).status).toBe(204);
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", s.cookie)).status).toBe(401);
  });
});

describe("password reset", () => {
  it("runs the forgot → verify-code → reset flow", async () => {
    await createUser(CUSTOMER);
    expect((await request(app).post("/api/v1/auth/password/forgot").send({ email: CUSTOMER.email })).status).toBe(202);
    const code = latestCodeFor(CUSTOMER.email)!;

    const bad = await request(app).post("/api/v1/auth/password/verify-code").send({ email: CUSTOMER.email, code: "999999" });
    expect(bad.status).toBe(400);

    const verify = await request(app).post("/api/v1/auth/password/verify-code").send({ email: CUSTOMER.email, code });
    expect(verify.status).toBe(200);
    const { resetToken } = verify.body.data;

    expect((await request(app).post("/api/v1/auth/password/reset").send({ resetToken, password: "NewPassword123!" })).status).toBe(204);

    // Old password no longer works; new one does.
    expect((await request(app).post("/api/v1/auth/login").send({ email: CUSTOMER.email, password: CUSTOMER.password })).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/login").send({ email: CUSTOMER.email, password: "NewPassword123!" })).status).toBe(200);
  });

  it("rejects an invalid reset token", async () => {
    const res = await request(app).post("/api/v1/auth/password/reset").send({ resetToken: "nope", password: "NewPassword123!" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("RESET_TOKEN_INVALID");
  });
});

describe("PATCH /api/v1/auth/password", () => {
  it("rejects a wrong current password", async () => {
    await createUser(CUSTOMER);
    const s = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    const res = await request(app).patch("/api/v1/auth/password").set("Cookie", s.cookie).send({ currentPassword: "wrong", newPassword: "NewPassword123!" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
  });
  it("changes the password and revokes other sessions", async () => {
    await createUser(CUSTOMER);
    const s = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    const other = await loginAs(app, CUSTOMER.email, CUSTOMER.password);
    const res = await request(app).patch("/api/v1/auth/password").set("Cookie", s.cookie).send({ currentPassword: CUSTOMER.password, newPassword: "NewPassword123!" });
    expect(res.status).toBe(204);
    // The other session's refresh token is revoked.
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", other.cookie)).status).toBe(401);
  });
});

describe("DELETE /api/v1/auth/account", () => {
  it("forbids staff", async () => {
    const agent = await createAndLogin(app, { email: "agent@koonage.test", role: "AGENT" });
    const res = await request(app).delete("/api/v1/auth/account").set("Cookie", agent.cookie).send({ password: "Password123!" });
    expect(res.status).toBe(403);
  });
  it("blocks deletion while the customer has active requests", async () => {
    const s = await createAndLogin(app, { email: "cust@example.com", role: "CUSTOMER", password: "Password123!" });
    await createRequest(app, s);
    const res = await request(app).delete("/api/v1/auth/account").set("Cookie", s.cookie).send({ password: "Password123!" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("HAS_ACTIVE_REQUESTS");
    expect(res.body.error.details.count).toBe(1);
  });
  it("deletes an account with no active requests", async () => {
    const s = await createAndLogin(app, { email: "cust2@example.com", role: "CUSTOMER", password: "Password123!" });
    const res = await request(app).delete("/api/v1/auth/account").set("Cookie", s.cookie).send({ password: "Password123!" });
    expect(res.status).toBe(204);
    expect((await request(app).post("/api/v1/auth/login").send({ email: "cust2@example.com", password: "Password123!" })).status).toBe(401);
  });
});

describe("Origin check (CSRF)", () => {
  it("rejects a foreign origin on a state-changing request", async () => {
    const res = await request(app).post("/api/v1/auth/login").set("Origin", "http://evil.example").send(CUSTOMER);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN_ORIGIN");
  });
  it("allows additional configured origins for CORS and state-changing requests", async () => {
    const secondOrigin = "http://localhost:4173";
    env.corsOrigins.push(secondOrigin);
    try {
      const preflight = await request(app)
        .options("/api/v1/auth/login")
        .set("Origin", secondOrigin)
        .set("Access-Control-Request-Method", "POST");
      expect(preflight.status).toBe(204);
      expect(preflight.headers["access-control-allow-origin"]).toBe(secondOrigin);

      await createUser(CUSTOMER);
      const login = await request(app)
        .post("/api/v1/auth/login")
        .set("Origin", secondOrigin)
        .send({ email: CUSTOMER.email, password: CUSTOMER.password });
      expect(login.status).toBe(200);
      expect(login.headers["access-control-allow-origin"]).toBe(secondOrigin);
    } finally {
      env.corsOrigins.splice(env.corsOrigins.indexOf(secondOrigin), 1);
    }
  });
  it("accepts an allowed origin and a missing origin", async () => {
    await createUser(CUSTOMER);
    expect((await request(app).post("/api/v1/auth/login").set("Origin", "http://localhost:5173").send({ email: CUSTOMER.email, password: CUSTOMER.password })).status).toBe(200);
    expect((await request(app).post("/api/v1/auth/login").send({ email: CUSTOMER.email, password: CUSTOMER.password })).status).toBe(200);
  });
});
