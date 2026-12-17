import type { UserRole } from "../generated/prisma/client";

interface UserLike {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
}

// Public shape of a user. Never includes the password hash.
export function serializeUser(user: UserLike) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}
