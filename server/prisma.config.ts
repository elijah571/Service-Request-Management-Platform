import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prisma 7 reads the datasource URL from here (not from the schema datasource
// block) and uses `migrations.seed` for `prisma db seed`.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Runtime queries use least-privilege DATABASE_URL; deploy migrations with
    // the schema-owner DIRECT_URL when one is configured.
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
