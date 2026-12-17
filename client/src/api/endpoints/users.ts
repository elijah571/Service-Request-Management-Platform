import { request } from "../client";
import type { StaffMember } from "../types";

export const usersApi = {
  listStaff: () => request<StaffMember[]>("/users?role=AGENT,ADMIN"),
  createAgent: (body: { name: string; email: string; password: string }) =>
    request<StaffMember>("/users", { method: "POST", body }),
};
