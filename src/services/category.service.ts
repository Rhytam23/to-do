import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { CATEGORY_COLORS, type CategoryCreateInput, type CategoryUpdateInput } from "@/types/category";
import type { TaskCategory } from "@/types/task";

/*
 * Categories are per user. Every query is scoped by userId. Names are unique per user
 * ignoring case; the schema only enforces exact uniqueness, so this check lives here.
 */

const select = { id: true, name: true, color: true } as const;

export async function listCategories(userId: string): Promise<TaskCategory[]> {
  return prisma.category.findMany({ where: { userId }, select, orderBy: { name: "asc" } });
}

async function assertNameFree(userId: string, name: string, exceptId?: string) {
  const clash = await prisma.category.findFirst({
    where: {
      userId,
      name: { equals: name, mode: "insensitive" },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (clash) throw errors.validation("You already have a category with this name.", { name: "This name is taken." });
}

async function findOwned(userId: string, id: string) {
  const category = await prisma.category.findFirst({ where: { id, userId }, select: { id: true } });
  if (!category) throw errors.notFound("Category");
  return category;
}

export async function createCategory(userId: string, input: CategoryCreateInput): Promise<TaskCategory> {
  await assertNameFree(userId, input.name);
  const count = await prisma.category.count({ where: { userId } });
  return prisma.category.create({
    data: { userId, name: input.name, color: input.color ?? CATEGORY_COLORS[count % CATEGORY_COLORS.length] },
    select,
  });
}

export async function updateCategory(userId: string, id: string, input: CategoryUpdateInput): Promise<TaskCategory> {
  await findOwned(userId, id);
  if (input.name !== undefined) await assertNameFree(userId, input.name, id);
  return prisma.category.update({ where: { id }, data: input, select });
}

/** Tasks in the category keep existing. Their categoryId becomes null (ON DELETE SET NULL). */
export async function deleteCategory(userId: string, id: string): Promise<void> {
  await findOwned(userId, id);
  await prisma.category.delete({ where: { id } });
}
