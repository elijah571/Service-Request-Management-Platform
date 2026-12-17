import { prisma } from "../../lib/prisma";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../utils/AppError";
import { cacheDelete, cacheGet, cacheSet, cacheDeletePrefix } from "../../lib/redis";
import type { CreateCategoryInput, UpdateCategoryInput } from "./categories.schemas";

function serializeCategory(category: { id: string; name: string; description: string | null; isActive: boolean; createdAt: Date; updatedAt: Date }) {
  return { ...category, createdAt: category.createdAt.toISOString(), updatedAt: category.updatedAt.toISOString() };
}

export async function listCategories(includeInactive = false) {
  const cacheKey = `srm:cache:categories:${includeInactive ? "all" : "active"}`;
  const cached = await cacheGet<ReturnType<typeof serializeCategory>[]>(cacheKey);
  if (cached) return cached;
  const rows = await prisma.requestCategory.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const result = rows.map(serializeCategory);
  await cacheSet(cacheKey, result, 60);
  return result;
}

export async function createCategory(input: CreateCategoryInput, actorId: string) {
  try {
    const row = await prisma.requestCategory.create({
      data: { name: input.name, description: input.description, createdById: actorId },
    });
    await invalidateCategoryCache();
    return serializeCategory(row);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw AppError.categoryNameTaken();
    }
    throw error;
  }
}

export async function updateCategory(id: string, input: UpdateCategoryInput) {
  try {
    const result = await prisma.requestCategory.updateMany({ where: { id }, data: input });
    if (result.count === 0) throw AppError.notFound("Category not found");
    const row = await prisma.requestCategory.findUniqueOrThrow({ where: { id } });
    await invalidateCategoryCache();
    return serializeCategory(row);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw AppError.categoryNameTaken();
    }
    throw error;
  }
}

async function invalidateCategoryCache() {
  await Promise.all([
    cacheDelete("srm:cache:categories:active"),
    cacheDelete("srm:cache:categories:all"),
    cacheDeletePrefix("srm:cache:requests:"),
  ]);
}
