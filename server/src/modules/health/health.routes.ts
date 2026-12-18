import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import { redisClient } from "../../lib/redis";

export const healthRouter = Router();

// Liveness: the process is up and answering. No dependencies checked.
healthRouter.get("/health", (_req, res) => {
  res.json({ data: { status: "ok" } });
});

// Readiness: the database answers. The load balancer uses this to decide
// whether to send traffic. A failure returns 503, not a stack trace.
healthRouter.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    if (redisClient && !redisClient.isReady) throw new Error("Redis is not ready");
    res.json({ data: { status: "ready" } });
  } catch {
    throw AppError.serviceUnavailable("A required service is not reachable");
  }
});
