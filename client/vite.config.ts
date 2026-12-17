/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The dev server forwards /api to the local API, so the browser talks to one
// origin and cookies stay first-party — the same shape as the Vercel rewrite.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:4000", changeOrigin: false },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // React Query's fire-and-forget `mutate` reports via onError but can still
    // bubble a settled rejection as "unhandled" in jsdom.
    dangerouslyIgnoreUnhandledErrors: true,
  },
});
