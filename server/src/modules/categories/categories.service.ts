import { prisma } from "../../lib/prisma";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../utils/AppError";
import { cacheGetOrSet, cacheInvalidateNamespace } from "../../lib/redis";
import type { CreateCategoryInput, UpdateCategoryInput } from "./categories.schemas";

function serializeCategory(category: { id: string; name: string; description: string | null; isActive: boolean; createdAt: Date; updatedAt: Date }) {
  return { ...category, createdAt: category.createdAt.toISOString(), updatedAt: category.updatedAt.toISOString() };
}

export async function listCategories(includeInactive = false) {
  return cacheGetOrSet(
    { ns: "categories", id: includeInactive ? "all" : "active" },
    60,
    async () => {
      const rows = await prisma.requestCategory.findMany({
        where: includeInactive ? {} : { isActive: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
      return rows.map(serializeCategory);
    },
  );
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

// Request payloads embed category data, so a category change invalidates both.
async function invalidateCategoryCache() {
  await Promise.all([
    cacheInvalidateNamespace("categories"),
    cacheInvalidateNamespace("requests"),
  ]);
}
