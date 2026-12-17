import { z } from "zod";
import { emailField, nameField, passwordField } from "../../utils/fields";

// Only staff roles can be filtered for; customers are never listed here.
export const listUsersQuery = z.strictObject({
  role: z.enum(["AGENT", "ADMIN"]).optional(),
});

// This endpoint creates agents only; it cannot create admins.
export const createAgentSchema = z.strictObject({
  name: nameField,
  email: emailField,
  password: passwordField,
});

export type ListUsersQuery = z.infer<typeof listUsersQuery>;
export type CreateAgentInput = z.infer<typeof createAgentSchema>;
