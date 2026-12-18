import request from "supertest";
import type { Express } from "express";
import type { Session } from "./auth";
import { categoryId } from "./db";

const DEFAULTS = {
  title: "Printer is broken",
  description: "The office printer keeps jamming on every job.",
  priority: "MEDIUM",
};

// Creates a request as the given (customer) session and returns the request DTO.
export async function createRequest(
  app: Express,
  session: Session,
  overrides: Partial<typeof DEFAULTS> = {},
) {
  const res = await request(app)
    .post("/api/v1/requests")
    .set("Cookie", session.cookie)
    .send({ ...DEFAULTS, ...overrides, categoryId: await categoryId() });
  if (res.status !== 201) {
    throw new Error(
      `createRequest failed (${res.status}): ${JSON.stringify(res.body)}`,
    );
  }
  return res.body.data as {
    id: string;
    reference: string;
    status: string;
    version: number;
    assignee: { id: string } | null;
  };
}
