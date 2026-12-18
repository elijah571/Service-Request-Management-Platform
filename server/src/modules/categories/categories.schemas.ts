import { z } from "zod";

export const createCategorySchema = z.strictObject({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(255).optional(),
});

export const updateCategorySchema = z.strictObject({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(255).nullable().optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const categoryIdSchema = z.strictObject({ id: z.string().uuid() });
export const listCategoriesQuerySchema = z.strictObject({
  includeInactive: z.enum(["true", "false"]).optional(),
});
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
