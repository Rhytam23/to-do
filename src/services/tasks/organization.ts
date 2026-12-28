import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { slotPositionsFor } from "@/features/tasks/reorder";
import type { Task } from "@/types/task";
import { PERSONAL, findOwnedTask } from "./access";
import { getTask } from "./queries";

/** Soft delete (sets deletedAt) so the action can be undone. Subtasks go with their parent. */
export async function deleteTask(userId: string, id: string): Promise<void> {
  await findOwnedTask(userId, id);
  const now = new Date();
  await prisma.task.updateMany({
    where: { userId, ...PERSONAL, deletedAt: null, OR: [{ id }, { parentId: id }] },
    data: { deletedAt: now },
  });
}

/** Reverses a soft delete. Used by the undo toast. */
export async function restoreTask(userId: string, id: string): Promise<Task> {
  const task = await findOwnedTask(userId, id, true);
  // deleteTask stamps the parent and its active children in a single update.
  if (task.deletedAt) {
    await prisma.task.updateMany({
      where: { userId, ...PERSONAL, deletedAt: task.deletedAt, OR: [{ id }, { parentId: id }] },
      data: { deletedAt: null },
    });
  }
  return getTask(userId, id);
}

/** Saves a manual order. `ids` must be the user's own open top-level tasks in their new order. */
export async function reorderTasks(userId: string, ids: string[]): Promise<void> {
  const unique = [...new Set(ids)];
  const rows = await prisma.task.findMany({
    where: { userId, ...PERSONAL, deletedAt: null, archivedAt: null, completedAt: null, parentId: null, id: { in: unique } },
    select: { id: true, position: true },
  });
  if (rows.length !== unique.length) throw errors.validation("Some tasks could not be reordered.");
  // Reordered tasks take the slots they already hold, so tasks outside a filtered view keep their place.
  const updates = slotPositionsFor(unique, new Map(rows.map((r) => [r.id, r.position])));
  await prisma.$transaction(async (tx) => {
    const values = Prisma.join(updates.map(({ id, position }) => Prisma.sql`(${id}, ${position}::integer)`));
    const count = await tx.$executeRaw`
      UPDATE "Task" t SET "position" = v.pos, "updatedAt" = NOW()
      FROM (VALUES ${values}) AS v(id, pos)
      WHERE t.id = v.id AND t."userId" = ${userId} AND t."teamId" IS NULL
        AND t."parentId" IS NULL AND t."deletedAt" IS NULL AND t."archivedAt" IS NULL AND t."completedAt" IS NULL`;
    if (count !== unique.length) throw errors.conflict("Tasks changed. Reload before reordering.");
  });
}
