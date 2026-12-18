import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../../src/middleware/rateLimit";
import { errorHandler } from "../../src/middleware/errorHandler";

// Build a tiny app with a low limit so we can exercise the 429 path without
// affecting the shared limiter used by the real auth routes.
function appWithLimit(max: number) {
  const app = express();
  app.post("/try", createRateLimiter(max, "test:rate-limit:"), (_req, res) => {
    res.json({ data: "ok" });
  });
  app.use(errorHandler);
  return app;
}

describe("rate limiter", () => {
  it("returns 429 RATE_LIMITED once the limit is exceeded", async () => {
    const app = appWithLimit(2);

    const first = await request(app).post("/try");
    const second = await request(app).post("/try");
    const third = await request(app).post("/try");

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe("RATE_LIMITED");
  });
});
