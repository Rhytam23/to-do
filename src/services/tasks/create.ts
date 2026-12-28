import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { resolveStartAt } from "@/features/tasks/start";
import type { Task } from "@/types/task";
import type { TaskCreateInput } from "@/types/schemas";
import { normalizeTags, findOwnedTask, assertOwnedCategory, assertOwnedProject, nextPosition } from "./access";
import { getTask } from "./queries";

export async function createTask(userId: string, input: TaskCreateInput): Promise<Task> {
  const now = new Date();
  await assertOwnedProject(userId, input.projectId);
  await assertOwnedCategory(userId, input.categoryId);

  let projectId = input.projectId ?? null;
  if (input.parentId) {
    const parent = await findOwnedTask(userId, input.parentId);
    if (parent.parentId) throw errors.validation("Subtasks can only be nested one level deep.", { parentId: "Nested subtasks are not supported." });
    projectId = parent.projectId; // subtasks live in their parent's project
  }

  const tagNames = normalizeTags(input.tags);
  const position = await nextPosition(userId, input.parentId ?? null);

  const created = await prisma.$transaction(async (tx) => {
    const tagIds: string[] = [];
    for (const name of tagNames) {
      const tag = await tx.tag.upsert({
        where: { userId_name: { userId, name } },
        create: { userId, name },
        update: {},
        select: { id: true },
      });
      tagIds.push(tag.id);
    }

    return tx.task.create({
      data: {
        userId,
        title: input.title,
        notes: input.notes ?? "",
        projectId,
        categoryId: input.categoryId ?? null,
        parentId: input.parentId ?? null,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        timeZone: input.timeZone,
        dueHasTime: input.dueHasTime ?? false,
        startAt: resolveStartAt(input.startAt, now),
        priority: input.priority ?? "medium",
        recurrence: input.recurrence ?? null,
        reminderAt: input.reminderAt ? new Date(input.reminderAt) : null,
        position,
        tags: { create: tagIds.map((tagId) => ({ tagId })) },
        checklist: {
          create: (input.checklist ?? []).map((item, i) => ({ title: item.title, done: item.done, position: i })),
        },
      },
      select: { id: true },
    });
  });

  return getTask(userId, created.id);
}
