import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../config/env";
import { PrismaClient } from "../generated/prisma/client";

// Prisma 7 requires a driver adapter. One pooled pg adapter per process.
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma = new PrismaClient({
  adapter,
  // Quiet during tests (expected constraint violations are asserted on).
  log: env.isTest ? [] : env.isDevelopment ? ["warn", "error"] : ["error"],
});

export type { PrismaClient } from "../generated/prisma/client";
