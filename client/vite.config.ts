/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Proxy /api through Vite so the browser stays same-origin and session cookies work.
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const backendUrl = env.VITE_BACKEND_URL;

  if (command === "serve" && !backendUrl) {
    throw new Error("VITE_BACKEND_URL must be set in client/.env");
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      ...(backendUrl
        ? { proxy: { "/api": { target: backendUrl, changeOrigin: false } } }
        : {}),
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      css: false,
    },
  };
});
