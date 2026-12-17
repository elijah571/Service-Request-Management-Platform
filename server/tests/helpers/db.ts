import { prisma } from "../../src/lib/prisma";

// Wipes all data and resets identity sequences (e.g. reference_no) so each test
// starts clean. CASCADE handles the RESTRICT foreign keys for truncation.
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "request_events","refresh_tokens","service_requests","users" RESTART IDENTITY CASCADE',
  );
}
