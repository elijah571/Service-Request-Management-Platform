import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { buildApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { resetDatabase } from "../helpers/db";
import { createAndLogin, type Session } from "../helpers/auth";

const app = buildApp();
let customer: Session;
let admin: Session;

beforeEach(async () => {
  await resetDatabase();
  customer = await createAndLogin(app, { email: "customer@example.test", role: "CUSTOMER" });
  admin = await createAndLogin(app, { email: "admin@example.test", role: "ADMIN" });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("request category management", () => {
  it("lists active categories for signed-in users and hides inactive categories", async () => {
    const created = await request(app)
      .post("/api/v1/categories")
      .set("Cookie", admin.cookie)
      .send({ name: "Facilities" });
    expect(created.status).toBe(201);

    const deactivated = await request(app)
      .patch(`/api/v1/categories/${created.body.data.id}`)
      .set("Cookie", admin.cookie)
      .send({ isActive: false });
    expect(deactivated.status).toBe(200);

    const activeList = await request(app).get("/api/v1/categories").set("Cookie", customer.cookie);
    expect(activeList.status).toBe(200);
    expect(activeList.body.data.some((category: { name: string }) => category.name === "Facilities")).toBe(false);

    const allList = await request(app).get("/api/v1/categories?includeInactive=true").set("Cookie", admin.cookie);
    expect(allList.body.data.some((category: { name: string; isActive: boolean }) => category.name === "Facilities" && !category.isActive)).toBe(true);

    const forbidden = await request(app).get("/api/v1/categories?includeInactive=true").set("Cookie", customer.cookie);
    expect(forbidden.status).toBe(403);
  });

  it("rejects public category writes and duplicate names", async () => {
    const unauthenticated = await request(app).post("/api/v1/categories").send({ name: "Facilities" });
    expect(unauthenticated.status).toBe(401);

    const created = await request(app).post("/api/v1/categories").set("Cookie", admin.cookie).send({ name: "Facilities" });
    expect(created.status).toBe(201);
    const duplicate = await request(app).post("/api/v1/categories").set("Cookie", admin.cookie).send({ name: "Facilities" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("CATEGORY_NAME_TAKEN");
  });

  it("keeps an inactive category attached to existing requests", async () => {
    const created = await request(app).post("/api/v1/categories").set("Cookie", admin.cookie).send({ name: "Facilities" });
    const serviceRequest = await request(app)
      .post("/api/v1/requests")
      .set("Cookie", customer.cookie)
      .send({ title: "Door access", description: "The office entrance badge reader is not working.", categoryId: created.body.data.id });
    expect(serviceRequest.status).toBe(201);

    await request(app).patch(`/api/v1/categories/${created.body.data.id}`).set("Cookie", admin.cookie).send({ isActive: false });
    const detail = await request(app).get(`/api/v1/requests/${serviceRequest.body.data.id}`).set("Cookie", customer.cookie);
    expect(detail.body.data).toMatchObject({ categoryId: created.body.data.id, category: "Facilities" });
  });

  it("does not allow creation of a request with an inactive category", async () => {
    const created = await request(app).post("/api/v1/categories").set("Cookie", admin.cookie).send({ name: "Facilities" });
    await request(app).patch(`/api/v1/categories/${created.body.data.id}`).set("Cookie", admin.cookie).send({ isActive: false });
    const res = await request(app)
      .post("/api/v1/requests")
      .set("Cookie", customer.cookie)
      .send({ title: "Door access", description: "The office entrance badge reader is not working.", categoryId: created.body.data.id });
    expect(res.status).toBe(404);
  });
});
