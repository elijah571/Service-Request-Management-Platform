import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/password";
import { logger } from "../src/lib/logger";

async function main() {
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required to bootstrap the first administrator");
  }
  if (password.length < 12) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== "ADMIN") {
      throw new Error("SEED_ADMIN_EMAIL is already used by a non-administrator account");
    }
    logger.info("Configured administrator already exists; its password was not changed");
    return;
  }

  await prisma.user.create({
    data: {
      name: "Platform Admin",
      email,
      passwordHash: await hashPassword(password),
      role: "ADMIN",
      emailVerified: true,
    },
  });
  logger.info("Created the configured initial administrator");
}

main()
  .catch((err) => {
    logger.error({ err }, "Initial administrator bootstrap failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
