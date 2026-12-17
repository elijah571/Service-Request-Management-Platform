import { z } from "zod";

export const statusEnum = z.enum([
  "OPEN",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
]);
export const priorityEnum = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export const categoryEnum = z.enum([
  "HARDWARE",
  "SOFTWARE",
  "NETWORK",
  "ACCOUNT",
  "BILLING",
  "OTHER",
]);

// --- Create ---------------------------------------------------------------
export const createRequestSchema = z.strictObject({
  title: z.string().trim().min(1, "Title is required").max(150),
  description: z.string().trim().min(1, "Description is required").max(5000),
  category: categoryEnum,
  priority: priorityEnum.default("MEDIUM"),
});
export type CreateRequestInput = z.infer<typeof createRequestSchema>;

// Optional Idempotency-Key header (validated separately from the body).
export const idempotencyKeySchema = z.string().uuid();

// --- Params ---------------------------------------------------------------
export const idParamSchema = z.strictObject({ id: z.string().uuid() });
export type IdParam = z.infer<typeof idParamSchema>;

// --- List / search / filter / sort / paginate -----------------------------
// `status` is comma-separated; split then validate each value.
const statusListField = z
  .preprocess(
    (v) =>
      typeof v === "string"
        ? v.split(",").map((s) => s.trim()).filter(Boolean)
        : v,
    z.array(statusEnum).min(1),
  )
  .optional();

export const listRequestsQuery = z.strictObject({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  status: statusListField,
  priority: priorityEnum.optional(),
  category: categoryEnum.optional(),
  // A user id, or the literal "unassigned".
  assigneeId: z
    .union([z.literal("unassigned"), z.string().uuid()])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "updatedAt", "priority"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
export type ListRequestsQuery = z.infer<typeof listRequestsQuery>;

// --- Status change --------------------------------------------------------
export const changeStatusSchema = z.strictObject({
  status: statusEnum,
  note: z.string().trim().max(500).optional(),
  version: z.coerce.number().int().min(1),
});
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;

// --- Assignment -----------------------------------------------------------
// assigneeId is required but may be null (to unassign).
export const changeAssigneeSchema = z.strictObject({
  assigneeId: z.union([z.string().uuid(), z.null()]),
  version: z.coerce.number().int().min(1),
});
export type ChangeAssigneeInput = z.infer<typeof changeAssigneeSchema>;
