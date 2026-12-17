import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["tests/**/*.test.ts"],
    // Integration tests share one Postgres test database, so run files serially
    // to avoid cross-file interference. Each test cleans its own tables.
    fileParallelism: false,
    globalSetup: ["tests/globalSetup.ts"],
    setupFiles: ["tests/setup.ts"],
    hookTimeout: 30000,
    testTimeout: 30000,
  },
});
