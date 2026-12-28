import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";

export function normalizeTags(names: string[] | undefined): string[] {
  if (!names) return [];
  return [...new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean))];
}

export async function assertOwnedProject(userId: string, projectId: string | null | undefined) {
  if (!projectId) return;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId }, select: { id: true } });
  if (!project) throw errors.notFound("Project");
}

export async function assertOwnedCategory(userId: string, categoryId: string | null | undefined) {
  if (!categoryId) return;
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true } });
  if (!category) throw errors.notFound("Category");
}

/*
 * Personal tasks only: teamId must be null. Team tasks are read and written only through
 * the team service, which checks membership on the server.
 */
export const PERSONAL = { teamId: null } as const;

export async function findOwnedTask(userId: string, id: string, includeDeleted = false, db: Prisma.TransactionClient = prisma) {
  const row = await db.task.findFirst({
    where: { id, userId, ...PERSONAL, ...(includeDeleted ? {} : { deletedAt: null }) },
  });
  if (!row) throw errors.notFound("Task");
  return row;
}

export async function nextPosition(userId: string, parentId: string | null): Promise<number> {
  const agg = await prisma.task.aggregate({
    where: { userId, ...PERSONAL, parentId, deletedAt: null },
    _max: { position: true },
  });
  return (agg._max.position ?? -1) + 1;
}
