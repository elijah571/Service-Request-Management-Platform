import { buildApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";
import { logger } from "./lib/logger";
import { connectRedis, disconnectRedis } from "./lib/redis";
import { verifyEmailTransport } from "./lib/email";

const app = buildApp();
let server: ReturnType<typeof app.listen> | undefined;

async function start() {
  if (env.REDIS_URL) await connectRedis();
  // Non-blocking: just reports whether email is enabled, so SMTP problems are
  // visible at boot (in dev and in the container) instead of surfacing later.
  void verifyEmailTransport();
  server = app.listen(env.PORT, () => {
    logger.info(`API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}
void start().catch((err) => {
  logger.error({ err }, "API startup failed");
  process.exit(1);
});

// Graceful shutdown: stop accepting connections, finish in-flight requests,
// then close the database pool. Forced exit if it takes too long.
async function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);

  const forceExit = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  const activeServer = server;
  if (!activeServer) return;
  activeServer.close(async (err) => {
    if (err) {
      logger.error({ err }, "Error during server close");
      process.exit(1);
    }
    try {
      await prisma.$disconnect();
      await disconnectRedis();
      logger.info("Shutdown complete");
      process.exit(0);
    } catch (e) {
      logger.error({ err: e }, "Error disconnecting Prisma");
      process.exit(1);
    }
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
});
