import request from "supertest";
import type { Express } from "express";
import { prisma } from "../../src/lib/prisma";
import { hashPassword } from "../../src/lib/password";
import { outbox } from "../../src/lib/email";
import type { UserRole } from "../../src/generated/prisma/client";
import { parseSetCookie, cookieHeader, type CookieJar } from "./http";

// Reads the most recent 6-digit code emailed to an address (from the test outbox).
export function latestCodeFor(email: string): string | null {
  for (let i = outbox.length - 1; i >= 0; i--) {
    if (outbox[i]!.to.toLowerCase() === email.toLowerCase()) {
      return /\b(\d{6})\b/.exec(outbox[i]!.text)?.[1] ?? null;
    }
  }
  return null;
}

interface SeedUserInput {
  name?: string;
  email: string;
  password?: string;
  role?: UserRole;
}

// Inserts a user directly (bypassing the customer-only registration path) so
// tests can create AGENT and ADMIN accounts.
export async function createUser(input: SeedUserInput) {
  const password = input.password ?? "Password123!";
  const user = await prisma.user.create({
    data: {
      name: input.name ?? "Test User",
      email: input.email.trim().toLowerCase(),
      passwordHash: await hashPassword(password),
      role: input.role ?? "CUSTOMER",
      emailVerified: true,
    },
  });
  return { user, password };
}

export interface Session {
  jar: CookieJar;
  cookie: string;
  user: { id: string; name: string; email: string; role: UserRole };
}

// Logs in via the API and returns a cookie jar plus a ready Cookie header.
export async function loginAs(
  app: Express,
  email: string,
  password: string,
): Promise<Session> {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  if (res.status !== 200) {
    throw new Error(`login failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  const jar = parseSetCookie(res);
  return { jar, cookie: cookieHeader(jar), user: res.body.data };
}

// Creates a user and logs them in, in one step.
export async function createAndLogin(
  app: Express,
  input: SeedUserInput,
): Promise<Session> {
  const { password } = await createUser(input);
  return loginAs(app, input.email, password);
}
