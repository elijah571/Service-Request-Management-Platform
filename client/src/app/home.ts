import type { Role } from "../api/types";

export function homePathFor(role: Role): string {
  if (role === "CUSTOMER") return "/requests";
  if (role === "AGENT") return "/overview";
  return "/dashboard";
}
