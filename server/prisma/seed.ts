import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/password";
import { logger } from "../src/lib/logger";

/**
 * Creates the first admin account from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
 * Idempotent: running it again does not create duplicates and does not reset an
 * existing admin's password. Admins exist only via this script (see section 2).
 */
async function main() {
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set to seed the admin account",
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // Ensure the account is an admin, but never overwrite the password.
    if (existing.role !== "ADMIN") {
      await prisma.user.update({ where: { email }, data: { role: "ADMIN" } });
      logger.info(`Promoted existing user ${email} to ADMIN`);
    } else {
      logger.info(`Admin ${email} already exists; nothing to do`);
    }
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
  logger.info(`Created admin account ${email}`);
}

main()
  .catch((err) => {
    logger.error({ err }, "Seed failed");
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
