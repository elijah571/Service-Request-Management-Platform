import { z } from "zod";

// Query for the notification feed. `unread=true` narrows to unread only.
export const listNotificationsQuery = z.strictObject({
  unread: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuery>;

// Mark notifications read: either an explicit id list, or everything (`all`).
export const markReadSchema = z.union([
  z.strictObject({ all: z.literal(true) }),
  z.strictObject({ ids: z.array(z.string().uuid()).min(1).max(200) }),
]);
export type MarkReadInput = z.infer<typeof markReadSchema>;
