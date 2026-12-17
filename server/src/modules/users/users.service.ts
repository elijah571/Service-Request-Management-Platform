import { prisma } from "../../lib/prisma";
import { Prisma, type UserRole } from "../../generated/prisma/client";
import { hashPassword } from "../../lib/password";
import { AppError } from "../../utils/AppError";
import { serializeUser } from "../../utils/serialize";
import type { CreateAgentInput } from "./users.schemas";

const STAFF_ROLES: UserRole[] = ["AGENT", "ADMIN"];

// Lists staff for the assignee picker and the team page. Without a filter it
// returns all staff (agents and admins); customers are never included.
export async function listStaff(role?: UserRole) {
  const users = await prisma.user.findMany({
    where: { role: role ? role : { in: STAFF_ROLES } },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return users.map(serializeUser);
}

// Creates an agent account. The role is fixed to AGENT; this path can never
// create an admin.
export async function createAgent(input: CreateAgentInput) {
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        role: "AGENT",
      },
    });
    return serializeUser(user);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw AppError.emailTaken();
    }
    throw err;
  }
}
