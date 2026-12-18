import { prisma } from "../../src/lib/prisma";

// Wipes all data and resets identity sequences (e.g. reference_no) so each test
// starts clean. CASCADE handles the RESTRICT foreign keys for truncation.
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "notifications","request_events","refresh_tokens","service_requests","verification_codes","request_categories","users" RESTART IDENTITY CASCADE',
  );
  await prisma.requestCategory.createMany({ data: ["HARDWARE", "SOFTWARE", "NETWORK", "ACCOUNT", "BILLING", "OTHER"].map((name) => ({ name })) });
}

export async function categoryId(name = "HARDWARE") {
  const category = await prisma.requestCategory.findUniqueOrThrow({ where: { name }, select: { id: true } });
  return category.id;
}
