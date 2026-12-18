import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { logger } from "../src/lib/logger";

// Demo accounts use a shared password so the screens in the UI spec can be
// explored locally. Change these credentials before exposing a seeded system.
export const DEMO_PASSWORD = "SRM-Demo-2026!";

const demoUsers = [
  { name: "Ngozi Okafor", email: "ngozi@okaforpharmacy.ng", role: "CUSTOMER" as const },
  { name: "Aisha Bello", email: "aisha@srm-demo.local", role: "AGENT" as const },
  { name: "Tunde Bakare", email: "tunde@srm-demo.local", role: "ADMIN" as const },
  { name: "Chidi Nwosu", email: "chidi@srm-demo.local", role: "AGENT" as const },
  { name: "Tolu Adeyemi", email: "tolu@srm-demo.local", role: "AGENT" as const },
  { name: "Halima Musa", email: "halima@srm-demo.local", role: "AGENT" as const },
  { name: "Emeka Obi", email: "emeka@srm-demo.local", role: "AGENT" as const },
];

const demoRequests = [
  { no: 45, title: "Stock software freezes when printing invoices", description: "The stock system freezes every time we print invoices at the Garki branch.", category: "SOFTWARE" as const, priority: "HIGH" as const, status: "OPEN" as const, assignee: null, days: 0 },
  { no: 42, title: "Garki branch: no internet, cannot sell", description: "Router lights have been off since 8am. All 4 computers at the Garki branch are offline, so we cannot sell. Customers are waiting.", category: "NETWORK" as const, priority: "URGENT" as const, status: "RESOLVED" as const, assignee: "aisha@srm-demo.local", days: 2, note: "New router installed. All 4 computers are online." },
  { no: 39, title: "Receipt printer prints blank pages", description: "The receipt printer is feeding paper but printing blank pages.", category: "HARDWARE" as const, priority: "MEDIUM" as const, status: "IN_PROGRESS" as const, assignee: "chidi@srm-demo.local", days: 1 },
  { no: 31, title: "Add 2 new pharmacists to the stock system", description: "Please create stock system accounts for two new pharmacists.", category: "ACCOUNT" as const, priority: "LOW" as const, status: "CLOSED" as const, assignee: "aisha@srm-demo.local", days: 12 },
  { no: 27, title: "Charged twice for the November support plan", description: "Our November support plan payment appears twice on the account.", category: "BILLING" as const, priority: "MEDIUM" as const, status: "CLOSED" as const, assignee: "tolu@srm-demo.local", days: 20 },
  { no: 19, title: "Back office printer jams on every page", description: "The back office printer jams on every page and needs attention.", category: "HARDWARE" as const, priority: "MEDIUM" as const, status: "CANCELLED" as const, assignee: null, days: 30 },
  { no: 36, title: "Head office VPN drops every hour", description: "The VPN connection at head office drops about once an hour.", category: "NETWORK" as const, priority: "HIGH" as const, status: "IN_PROGRESS" as const, assignee: "aisha@srm-demo.local", days: 1 },
  { no: 35, title: "CCTV recorder offline", description: "The CCTV recorder at the branch has gone offline.", category: "HARDWARE" as const, priority: "HIGH" as const, status: "IN_PROGRESS" as const, assignee: "aisha@srm-demo.local", days: 2 },
  { no: 33, title: "Staff room switch keeps restarting", description: "The network switch restarts repeatedly in the staff room.", category: "NETWORK" as const, priority: "MEDIUM" as const, status: "IN_PROGRESS" as const, assignee: "aisha@srm-demo.local", days: 3 },
  { no: 43, title: "Wi-Fi slow in the meeting room", description: "Wi-Fi is very slow in the meeting room, especially during calls.", category: "NETWORK" as const, priority: "MEDIUM" as const, status: "ON_HOLD" as const, assignee: "aisha@srm-demo.local", days: 1, note: "Checking signal coverage; access point delivery is pending." },
  { no: 34, title: "New access point for the warehouse", description: "Please install a wireless access point in the warehouse.", category: "NETWORK" as const, priority: "LOW" as const, status: "OPEN" as const, assignee: "aisha@srm-demo.local", days: 4 },
  { no: 30, title: "Printer offline at reception", description: "The reception printer is offline and cannot receive jobs.", category: "HARDWARE" as const, priority: "MEDIUM" as const, status: "RESOLVED" as const, assignee: "chidi@srm-demo.local", days: 4 },
  { no: 28, title: "Router reset after power cut", description: "The router settings reset after a power cut.", category: "NETWORK" as const, priority: "MEDIUM" as const, status: "RESOLVED" as const, assignee: "tolu@srm-demo.local", days: 5 },
  { no: 26, title: "Set up guest Wi-Fi", description: "Set up guest Wi-Fi for visitors at the office.", category: "NETWORK" as const, priority: "LOW" as const, status: "RESOLVED" as const, assignee: "halima@srm-demo.local", days: 6 },
] as const;

async function main() {
  // Demo data is blocked in production by default to prevent accidental seeding.
  // Set SEED_ALLOW_DEMO=true to seed it intentionally (e.g. a review/demo env).
  if (env.NODE_ENV === "production" && process.env.SEED_ALLOW_DEMO !== "true") {
    throw new Error("Demo seed is disabled in production (set SEED_ALLOW_DEMO=true to override)");
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const users = new Map<string, string>();
  for (const demo of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: demo.email },
      update: { name: demo.name, role: demo.role, emailVerified: true, passwordHash, mustChangePassword: false, deletedAt: null },
      create: { ...demo, emailVerified: true, passwordHash },
    });
    users.set(demo.email, user.id);
  }

  // Retain the configurable first-admin workflow for installations that set it.
  const adminEmail = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail && env.SEED_ADMIN_PASSWORD) {
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (existing) {
      if (existing.role !== "ADMIN") await prisma.user.update({ where: { email: adminEmail }, data: { role: "ADMIN" } });
    } else {
      await prisma.user.create({
        data: { name: "Platform Admin", email: adminEmail, passwordHash: await hashPassword(env.SEED_ADMIN_PASSWORD), role: "ADMIN", emailVerified: true },
      });
    }
  }

  const customerId = users.get("ngozi@okaforpharmacy.ng")!;
  const categories = new Map<string, string>();
  for (const name of ["HARDWARE", "SOFTWARE", "NETWORK", "ACCOUNT", "BILLING", "OTHER"]) {
    const category = await prisma.requestCategory.upsert({
      where: { name },
      update: { isActive: true },
      create: { name },
    });
    categories.set(name, category.id);
  }

  for (const spec of demoRequests) {
    const assigneeId = spec.assignee ? users.get(spec.assignee)! : null;
    const categoryId = categories.get(spec.category)!;
    const createdAt = new Date(Date.now() - spec.days * 24 * 60 * 60 * 1000);
    const updatedAt = spec.status === "RESOLVED" ? new Date(createdAt.getTime() + 3 * 60 * 60 * 1000) : createdAt;
    const request = await prisma.serviceRequest.upsert({
      where: { referenceNo: spec.no },
      update: { title: spec.title, description: spec.description, categoryId, priority: spec.priority, status: spec.status, customerId, assigneeId, latestNote: "note" in spec ? spec.note : null, resolvedAt: spec.status === "RESOLVED" ? updatedAt : null, updatedAt },
      create: { referenceNo: spec.no, title: spec.title, description: spec.description, categoryId, priority: spec.priority, status: spec.status, customerId, assigneeId, latestNote: "note" in spec ? spec.note : null, resolvedAt: spec.status === "RESOLVED" ? updatedAt : null, createdAt, updatedAt },
    });

    await prisma.requestEvent.deleteMany({ where: { requestId: request.id } });
    await prisma.requestEvent.create({
      data: { requestId: request.id, actorId: customerId, type: "CREATED", toStatus: "OPEN", createdAt },
    });
    if (assigneeId) {
      await prisma.requestEvent.create({
        data: { requestId: request.id, actorId: users.get(spec.assignee!)!, type: "ASSIGNMENT_CHANGED", toAssigneeId: assigneeId, createdAt: new Date(createdAt.getTime() + 60_000) },
      });
    }
    if (spec.status !== "OPEN") {
      await prisma.requestEvent.create({
        data: { requestId: request.id, actorId: assigneeId ?? customerId, type: "STATUS_CHANGED", fromStatus: "OPEN", toStatus: spec.status, note: "note" in spec ? spec.note : null, createdAt: updatedAt },
      });
    }
  }

  const seededUsers = await prisma.user.findMany({ where: { email: { in: demoUsers.map((u) => u.email) } }, select: { email: true, role: true, emailVerified: true, passwordHash: true } });
  const allUsersVerified = demoUsers.every((expected) => {
    const actual = seededUsers.find((user) => user.email === expected.email);
    return actual?.role === expected.role && actual.emailVerified && Boolean(actual.passwordHash);
  });
  const allPasswordsVerified = await Promise.all(seededUsers.map((user) => verifyPassword(DEMO_PASSWORD, user.passwordHash)));
  const seededRequests = await prisma.serviceRequest.findMany({
    where: { referenceNo: { in: demoRequests.map((r) => r.no) }, customerId },
    select: { referenceNo: true, status: true, priority: true },
  });
  if (!allUsersVerified || !allPasswordsVerified.every(Boolean) || seededRequests.length !== demoRequests.length) {
    throw new Error(`Seed verification failed (users=${seededUsers.length}, requests=${seededRequests.length}, credentials=${allPasswordsVerified.filter(Boolean).length})`);
  }
  logger.info(`Verified ${seededUsers.length} demo users, ${seededRequests.length} demo requests, and all demo passwords`);
}

main()
  .catch((err) => {
    logger.error({ err }, "Seed failed");
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
