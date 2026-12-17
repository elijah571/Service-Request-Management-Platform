import { prisma } from "../../lib/prisma";
import { Prisma, type UserRole, type RequestStatus } from "../../generated/prisma/client";
import { hashPassword } from "../../lib/password";
import { AppError } from "../../utils/AppError";
import type { CreateAgentInput } from "./users.schemas";

const STAFF_ROLES: UserRole[] = ["AGENT", "ADMIN"];
const PENDING: RequestStatus[] = ["OPEN", "IN_PROGRESS", "ON_HOLD"];

interface StaffLike {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

function serializeStaff(user: StaffLike, pendingCount: number) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    pendingCount,
    createdAt: user.createdAt.toISOString(),
  };
}

// Pending-request counts per assignee, in one grouped query.
async function pendingCounts(userIds: string[]): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const grouped = await prisma.serviceRequest.groupBy({
    by: ["assigneeId"],
    where: { assigneeId: { in: userIds }, status: { in: PENDING } },
    _count: { _all: true },
  });
  const map = new Map<string, number>();
  for (const g of grouped) if (g.assigneeId) map.set(g.assigneeId, g._count._all);
  return map;
}

// Lists staff (agents and admins) with their pending workload.
export async function listStaff(role?: UserRole) {
  const users = await prisma.user.findMany({
    where: { role: role ? role : { in: STAFF_ROLES }, deletedAt: null },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const counts = await pendingCounts(users.map((u) => u.id));
  return users.map((u) => serializeStaff(u, counts.get(u.id) ?? 0));
}

// Creates an agent account that must set its own password on first sign-in.
export async function createAgent(input: CreateAgentInput) {
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        role: "AGENT",
        emailVerified: true,
        mustChangePassword: true,
      },
    });
    return serializeStaff(user, 0);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw AppError.emailTaken();
    }
    throw err;
  }
}
