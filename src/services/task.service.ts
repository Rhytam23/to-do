import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { nextOccurrence } from "@/features/recurrence/recurrence";
import { sortTasks } from "@/features/tasks/query";
import type { Task, TaskQuery } from "@/types/task";
import type { TaskCreateInput, TaskUpdateInput } from "@/types/schemas";

/*
 * Task service: all business rules for tasks. Every query is scoped by userId,
 * so one user can never read or change another user's rows. Route handlers pass
 * in the authenticated userId and never a client-supplied owner.
 */

const taskInclude = {
  tags: { include: { tag: { select: { name: true } } } },
  checklist: { orderBy: { position: "asc" as const } },
  subtasks: {
    where: { deletedAt: null },
    orderBy: { position: "asc" as const },
    select: { id: true, title: true, completedAt: true },
  },
} satisfies Prisma.TaskInclude;

type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

export function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    projectId: row.projectId,
    parentId: row.parentId,
    title: row.title,
    notes: row.notes,
    dueAt: row.dueAt?.toISOString() ?? null,
    dueHasTime: row.dueHasTime,
    priority: row.priority as Task["priority"],
    completed: row.completedAt !== null,
    completedAt: row.completedAt?.toISOString() ?? null,
    position: row.position,
    recurrence: (row.recurrence as Task["recurrence"]) ?? null,
    reminderAt: row.reminderAt?.toISOString() ?? null,
    tags: row.tags.map((t) => t.tag.name).sort(),
    checklist: row.checklist.map((c) => ({ id: c.id, title: c.title, done: c.done })),
    subtasks: row.subtasks.map((s) => ({ id: s.id, title: s.title, completed: s.completedAt !== null })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeTags(names: string[] | undefined): string[] {
  if (!names) return [];
  return [...new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean))];
}

async function assertOwnedProject(userId: string, projectId: string | null | undefined) {
  if (!projectId) return;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId }, select: { id: true } });
  if (!project) throw errors.notFound("Project");
}

async function findOwnedTask(userId: string, id: string, includeDeleted = false) {
  const row = await prisma.task.findFirst({
    where: { id, userId, ...(includeDeleted ? {} : { deletedAt: null }) },
  });
  if (!row) throw errors.notFound("Task");
  return row;
}

async function nextPosition(userId: string, parentId: string | null): Promise<number> {
  const agg = await prisma.task.aggregate({
    where: { userId, parentId, deletedAt: null },
    _max: { position: true },
  });
  return (agg._max.position ?? -1) + 1;
}

/** Lists top-level tasks (subtasks are returned inside their parent). */
export async function listTasks(userId: string, query: TaskQuery): Promise<Task[]> {
  const where: Prisma.TaskWhereInput = { userId, deletedAt: null, parentId: null };

  if (query.status === "completed") where.completedAt = { not: null };
  if (query.status === "open") where.completedAt = null;
  if (query.projectId === "none") where.projectId = null;
  else if (query.projectId) where.projectId = query.projectId;
  if (query.priority) where.priority = query.priority;
  if (query.tag) where.tags = { some: { tag: { name: query.tag.toLowerCase() } } };
  if (query.q) {
    // Case-insensitive, matching the client-side filter. SQLite was case-insensitive for
    // LIKE by default; PostgreSQL is not, so the mode is set explicitly.
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { notes: { contains: query.q, mode: "insensitive" } },
    ];
  }
  if (query.noDue) {
    where.dueAt = null;
  } else if (query.dueFrom || query.dueTo) {
    where.dueAt = {
      ...(query.dueFrom ? { gte: new Date(query.dueFrom) } : {}),
      ...(query.dueTo ? { lte: new Date(query.dueTo) } : {}),
    };
  }

  const rows = await prisma.task.findMany({
    where,
    include: taskInclude,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    take: 1000,
  });
  return sortTasks(rows.map(toTask), query.sort ?? "manual");
}

export async function getTask(userId: string, id: string): Promise<Task> {
  const row = await prisma.task.findFirst({
    where: { id, userId, deletedAt: null },
    include: taskInclude,
  });
  if (!row) throw errors.notFound("Task");
  return toTask(row);
}

export async function createTask(userId: string, input: TaskCreateInput): Promise<Task> {
  await assertOwnedProject(userId, input.projectId);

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
        parentId: input.parentId ?? null,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        dueHasTime: input.dueHasTime ?? false,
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

export async function updateTask(userId: string, id: string, input: TaskUpdateInput): Promise<Task> {
  const existing = await findOwnedTask(userId, id);
  if (input.projectId !== undefined) await assertOwnedProject(userId, input.projectId);

  const data: Prisma.TaskUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.notes !== undefined) data.notes = input.notes ?? "";
  if (input.projectId !== undefined) data.projectId = input.projectId;
  if (input.dueAt !== undefined) data.dueAt = input.dueAt ? new Date(input.dueAt) : null;
  if (input.dueHasTime !== undefined) data.dueHasTime = input.dueHasTime;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.recurrence !== undefined) data.recurrence = input.recurrence;
  if (input.reminderAt !== undefined) {
    data.reminderAt = input.reminderAt ? new Date(input.reminderAt) : null;
    data.reminderSentAt = null; // a new reminder time should fire again
  }

  // Completion, with recurrence: completing a recurring task rolls it forward to the next occurrence.
  let rolledForward = false;
  if (input.completed !== undefined) {
    if (input.completed && existing.completedAt === null) {
      if (existing.recurrence && existing.dueAt) {
        const rule = existing.recurrence as Parameters<typeof nextOccurrence>[1];
        const next = nextOccurrence(existing.dueAt, rule);
        const delta = next.getTime() - existing.dueAt.getTime();
        data.dueAt = next;
        data.completedAt = null;
        data.reminderSentAt = null;
        if (existing.reminderAt) data.reminderAt = new Date(existing.reminderAt.getTime() + delta);
        rolledForward = true;
      } else {
        data.completedAt = new Date();
      }
    } else if (!input.completed) {
      data.completedAt = null;
    }
  }

  await prisma.$transaction(async (tx) => {
    if (Object.keys(data).length > 0) {
      await tx.task.update({ where: { id }, data });
    }

    if (rolledForward) {
      await tx.checklistItem.updateMany({ where: { taskId: id }, data: { done: false } });
    }

    if (input.checklist !== undefined) {
      await tx.checklistItem.deleteMany({ where: { taskId: id } });
      if (input.checklist.length > 0) {
        await tx.checklistItem.createMany({
          data: input.checklist.map((item, i) => ({ taskId: id, title: item.title, done: item.done, position: i })),
        });
      }
    }

    if (input.tags !== undefined) {
      const names = normalizeTags(input.tags);
      await tx.taskTag.deleteMany({ where: { taskId: id } });
      for (const name of names) {
        const tag = await tx.tag.upsert({
          where: { userId_name: { userId, name } },
          create: { userId, name },
          update: {},
          select: { id: true },
        });
        await tx.taskTag.create({ data: { taskId: id, tagId: tag.id } });
      }
    }
  });

  return getTask(userId, id);
}

/** Soft delete (sets deletedAt) so the action can be undone. Subtasks go with their parent. */
export async function deleteTask(userId: string, id: string): Promise<void> {
  await findOwnedTask(userId, id);
  const now = new Date();
  await prisma.task.updateMany({
    where: { userId, deletedAt: null, OR: [{ id }, { parentId: id }] },
    data: { deletedAt: now },
  });
}

/** Reverses a soft delete. Used by the undo toast. */
export async function restoreTask(userId: string, id: string): Promise<Task> {
  await findOwnedTask(userId, id, true);
  await prisma.task.updateMany({
    where: { userId, deletedAt: { not: null }, OR: [{ id }, { parentId: id }] },
    data: { deletedAt: null },
  });
  return getTask(userId, id);
}

/** Saves a manual order. `ids` must be the user's own open top-level tasks in their new order. */
export async function reorderTasks(userId: string, ids: string[]): Promise<void> {
  const unique = [...new Set(ids)];
  const owned = await prisma.task.count({ where: { userId, deletedAt: null, id: { in: unique } } });
  if (owned !== unique.length) throw errors.validation("Some tasks could not be reordered.");
  await prisma.$transaction(
    unique.map((id, index) => prisma.task.update({ where: { id }, data: { position: index } })),
  );
}

/**
 * Returns reminders that are due and not yet sent, and marks them as sent in one step
 * so the same reminder is never delivered twice.
 */
export async function claimDueReminders(userId: string, now: Date = new Date()): Promise<Task[]> {
  const rows = await prisma.task.findMany({
    where: {
      userId,
      deletedAt: null,
      completedAt: null,
      reminderAt: { lte: now },
      reminderSentAt: null,
    },
    include: taskInclude,
    take: 25,
  });
  if (rows.length > 0) {
    await prisma.task.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { reminderSentAt: now },
    });
  }
  return rows.map(toTask);
}
