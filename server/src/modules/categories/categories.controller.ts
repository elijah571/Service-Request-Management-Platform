import type { Request, Response } from "express";
import * as categoriesService from "./categories.service";
import { requireUser } from "../../middleware/authenticate";
import { AppError } from "../../utils/AppError";
import { validatedBody, validatedParams, validatedQuery } from "../../middleware/validate";
import type { CreateCategoryInput, ListCategoriesQuery, UpdateCategoryInput } from "./categories.schemas";

export async function list(_req: Request, res: Response) {
  const user = requireUser(res);
  const query = validatedQuery<ListCategoriesQuery>(res);
  const includeInactive = query.includeInactive === "true";
  if (includeInactive && user.role !== "ADMIN") {
    throw AppError.forbidden();
  }
  const data = await categoriesService.listCategories(includeInactive);
  res.status(200).json({ data });
}

export async function create(_req: Request, res: Response) {
  const user = requireUser(res);
  const data = await categoriesService.createCategory(validatedBody<CreateCategoryInput>(res), user.id);
  res.status(201).json({ data });
}

export async function update(_req: Request, res: Response) {
  const { id } = validatedParams<{ id: string }>(res);
  const data = await categoriesService.updateCategory(id, validatedBody<UpdateCategoryInput>(res));
  res.status(200).json({ data });
}
