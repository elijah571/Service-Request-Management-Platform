import { execSync } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";

// Runs once before the whole suite: apply all migrations to the test database.
export default function setup() {
  dotenv.config({ path: path.resolve(process.cwd(), ".env.test"), override: true });
  const url = process.env.DATABASE_URL;
  if (!url || !/srm_test/.test(url)) {
    throw new Error("Test DATABASE_URL must point to the srm_test database");
  }
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url, NODE_ENV: "test" },
  });
}
