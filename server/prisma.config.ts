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
    url: env("DATABASE_URL"),
  },
});
