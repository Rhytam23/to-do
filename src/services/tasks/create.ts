import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { resolveStartAt } from "@/features/tasks/start";
import { inferListName } from "@/features/tasks/list-inference";
import { suggestPriority } from "@/features/tasks/priority-suggestion";
import { midnightInZone } from "@/features/recurrence/zoned";
import { Temporal } from "@js-temporal/polyfill";
import type { Task } from "@/types/task";
import type { TaskCreateInput } from "@/types/schemas";
import { normalizeTags, findOwnedTask, assertOwnedCategory, assertOwnedProject, nextPosition } from "./access";
import { getTask } from "./queries";

/** The user's list with this name, created at the end of their list order when it does not exist yet. */
async function findOrCreateList(userId: string, name: string): Promise<string> {
  const existing = await prisma.project.findFirst({
    where: { userId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) return existing.id;
  const last = await prisma.project.aggregate({ where: { userId }, _max: { position: true } });
  const created = await prisma.project.create({
    data: { userId, name, position: (last._max.position ?? -1) + 1 },
    select: { id: true },
  });
  return created.id;
}

export async function createTask(userId: string, input: TaskCreateInput): Promise<Task> {
  const now = new Date();
  await assertOwnedProject(userId, input.projectId);
  await assertOwnedCategory(userId, input.categoryId);

  let projectId = input.projectId ?? null;
  if (input.parentId) {
    const parent = await findOwnedTask(userId, input.parentId);
    if (parent.parentId) throw errors.validation("Subtasks can only be nested one level deep.", { parentId: "Nested subtasks are not supported." });
    projectId = parent.projectId; // subtasks live in their parent's project
  } else if (input.projectId === undefined) {
    // No list chosen: place the task by its title (issue #146). Null (Inbox) stays explicit.
    const listName = inferListName(input.title);
    if (listName) projectId = await findOrCreateList(userId, listName);
  }

  // No priority chosen: use the due-date rule in the user's zone, not a silent medium (issue #146).
  const zone = input.timeZone ?? "UTC";
  const dueAt = input.dueAt ? new Date(input.dueAt) : null;
  const priority =
    input.priority ??
    (dueAt
      ? suggestPriority(
          { dueAt, dueHasTime: input.dueHasTime ?? false },
          now,
          midnightInZone(Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(zone).toPlainDate().toString(), zone),
          zone,
        )?.priority
      : undefined) ??
    "medium";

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
        dueAt,
        timeZone: input.timeZone,
        dueHasTime: input.dueHasTime ?? false,
        startAt: resolveStartAt(input.startAt, now),
        priority,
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
