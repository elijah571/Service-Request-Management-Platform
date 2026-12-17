import { request } from "../client";
import type { StaffMember } from "../types";

export const usersApi = {
  // Omitting role returns both supported staff roles. The API accepts one role
  // per query, not a comma-separated list.
  listStaff: () => request<StaffMember[]>("/users"),
  createAgent: (body: { name: string; email: string; password: string }) =>
    request<StaffMember>("/users", { method: "POST", body }),
};
