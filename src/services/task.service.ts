import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { nextOccurrence } from "@/features/recurrence/recurrence";
import { completionLabel, resolveCompletion } from "@/features/tasks/completion";
import { slotPositionsFor } from "@/features/tasks/reorder";
import { normalizeTitle, summarizeRepeats, type RepeatSummary } from "@/features/tasks/repeat";
import { lateHistoryByType, latenessForTitle, rankDoFirst } from "@/features/tasks/do-first";
import { resolveStartAt } from "@/features/tasks/start";
import { checkFinishInstant } from "@/features/tasks/backdating";
import { truncateList } from "@/features/tasks/truncate";
import type { Recurrence, Task, TaskQuery } from "@/types/task";
import type { TaskCreateInput, TaskUpdateInput } from "@/types/schemas";

/*
 * Task service: all business rules for tasks. Every query is scoped by userId,
 * so one user can never read or change another user's rows. Route handlers pass
 * in the authenticated userId and never a client-supplied owner.
 */

export const taskInclude = {
  category: { select: { id: true, name: true, color: true } },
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
    startAt: row.startAt?.toISOString() ?? null,
    priority: row.priority as Task["priority"],
    completed: row.completedAt !== null,
    completedAt: row.completedAt?.toISOString() ?? null,
    completionLabel: completionLabel(row.completedAt, row.dueAt, row.dueHasTime),
    progress: row.progress,
    archived: row.archivedAt !== null,
    category: row.category ? { id: row.category.id, name: row.category.name, color: row.category.color } : null,
    teamId: row.teamId,
    assigneeId: row.assigneeId,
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

async function assertOwnedCategory(userId: string, categoryId: string | null | undefined) {
  if (!categoryId) return;
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true } });
  if (!category) throw errors.notFound("Category");
}

/*
 * Personal tasks only: teamId must be null. Team tasks are read and written only through
 * the team service, which checks membership on the server.
 */
const PERSONAL = { teamId: null } as const;

async function findOwnedTask(userId: string, id: string, includeDeleted = false, db: Prisma.TransactionClient = prisma) {
  const row = await db.task.findFirst({
    where: { id, userId, ...PERSONAL, ...(includeDeleted ? {} : { deletedAt: null }) },
  });
  if (!row) throw errors.notFound("Task");
  return row;
}

async function nextPosition(userId: string, parentId: string | null): Promise<number> {
  const agg = await prisma.task.aggregate({
    where: { userId, ...PERSONAL, parentId, deletedAt: null },
    _max: { position: true },
  });
  return (agg._max.position ?? -1) + 1;
}

export interface ListTasksResult {
  tasks: Task[];
  truncated: boolean;
}

/** Lists top-level tasks (subtasks are returned inside their parent). */
export async function listTasks(userId: string, query: TaskQuery): Promise<ListTasksResult> {
  // Archived tasks are hidden from every view except the Archived view.
  const where: Prisma.TaskWhereInput = {
    userId,
    ...PERSONAL,
    deletedAt: null,
    parentId: null,
    archivedAt: query.archived ? { not: null } : null,
  };
  if (query.categoryId) where.categoryId = query.categoryId;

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
  if (query.overdueNow && query.overdueDayStart) {
    where.completedAt = null;
    where.AND = [{ OR: [
      { dueHasTime: true, dueAt: { lt: new Date(query.overdueNow) } },
      { dueHasTime: false, dueAt: { lt: new Date(query.overdueDayStart) } },
    ] }];
  } else if (query.noDue) {
    where.dueAt = null;
  } else if (query.dueFrom || query.dueTo) {
    where.dueAt = {
      ...(query.dueFrom ? { gte: new Date(query.dueFrom) } : {}),
      ...(query.dueTo ? { lte: new Date(query.dueTo) } : {}),
    };
  }

  const limit = 1000;
  let skip = ((query.page ?? 1) - 1) * limit;
  const manual: Prisma.TaskOrderByWithRelationInput[] = [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }];
  const orderBy: Prisma.TaskOrderByWithRelationInput[] =
    query.sort === "title" ? [{ title: "asc" }, ...manual] :
    query.sort === "created" ? [{ createdAt: "desc" }, { id: "asc" }] :
    query.sort === "due" || query.sort === "priority" ? [{ dueAt: "asc" }, ...manual] : manual;

  // Priority is a string column. Read the three disjoint groups in business order.
  const groups = query.sort === "priority" && !query.priority ? ["high", "medium", "low"] : [query.priority];
  const rows: TaskRow[] = [];
  for (const priority of groups) {
    const scoped = { ...where, priority };
    if (skip && groups.length > 1) {
      const count = await prisma.task.count({ where: scoped });
      if (skip >= count) { skip -= count; continue; }
    }
    rows.push(...await prisma.task.findMany({
      where: scoped, include: taskInclude, orderBy, skip, take: limit + 1 - rows.length,
    }));
    if (rows.length > limit) break;
    skip = 0;
  }
  const { items, truncated } = truncateList(rows, limit);
  return { tasks: items.map(toTask), truncated };
}

/**
 * Earlier personal tasks with the same title (case-insensitive, trimmed), summarised for the
 * "you've added this before" hint (issue #58). Read-only: nothing is created.
 */
export async function findRepeatSummary(
  userId: string,
  title: string,
  now: Date = new Date(),
): Promise<RepeatSummary | null> {
  const key = normalizeTitle(title);
  if (!key) return null;
  const rows = await prisma.task.findMany({
    where: {
      userId,
      ...PERSONAL,
      parentId: null,
      deletedAt: null,
      title: { equals: key, mode: "insensitive" },
    },
    select: { title: true, createdAt: true, completedAt: true, priority: true, dueAt: true },
    take: 500,
  });
  return summarizeRepeats(
    title,
    rows.map((r) => ({ ...r, priority: r.priority as Task["priority"] })),
    now,
  );
}

export async function getTask(userId: string, id: string, db: Prisma.TransactionClient = prisma): Promise<Task> {
  const row = await db.task.findFirst({
    where: { id, userId, ...PERSONAL, deletedAt: null },
    include: taskInclude,
  });
  if (!row) throw errors.notFound("Task");
  return toTask(row);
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

function updatedDate(value: string | null | undefined, current: Date | null): Date | null {
  if (value === undefined) return current;
  return value === null ? null : new Date(value);
}

export async function updateTask(
  userId: string, id: string, input: TaskUpdateInput, transaction?: Prisma.TransactionClient,
): Promise<Task> {
  const existing = await findOwnedTask(userId, id, false, transaction);
  if (input.projectId !== undefined) await assertOwnedProject(userId, input.projectId);
  if (input.categoryId !== undefined) await assertOwnedCategory(userId, input.categoryId);

  const now = new Date();
  const data: Prisma.TaskUncheckedUpdateInput = {};
  // Completion uses the schedule after this PATCH. Only omitted fields keep their old values.
  const recurrence = input.recurrence === undefined ? existing.recurrence : input.recurrence;
  const dueAt = updatedDate(input.dueAt, existing.dueAt);
  const reminderAt = updatedDate(input.reminderAt, existing.reminderAt);
  const startAt = input.startAt === undefined ? existing.startAt : resolveStartAt(input.startAt, existing.createdAt);

  if (input.title !== undefined) data.title = input.title;
  if (input.notes !== undefined) data.notes = input.notes ?? "";
  if (input.projectId !== undefined) data.projectId = input.projectId;
  if (input.categoryId !== undefined) data.categoryId = input.categoryId;
  if (input.dueAt !== undefined) data.dueAt = dueAt;
  if (input.dueHasTime !== undefined) data.dueHasTime = input.dueHasTime;
  if (input.startAt !== undefined) data.startAt = startAt;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.recurrence !== undefined) data.recurrence = input.recurrence;
  if (input.reminderAt !== undefined) {
    data.reminderAt = reminderAt;
    data.reminderSentAt = null; // a new reminder time should fire again
  }
  if (input.archived !== undefined) data.archivedAt = input.archived ? now : null;

  // Progress and completion. Progress 100 completes; reopening caps progress at 99.
  const state = resolveCompletion(
    { progress: existing.progress, completedAt: existing.completedAt },
    { progress: input.progress, completed: input.completed },
    now,
  );

  // Back-entered finish date (issue #57). Only for a completed, non-recurring task.
  let finishAt: Date | null = null;
  if (input.completedAt !== undefined) {
    if (recurrence) {
      const message = "Recurring tasks can't be back-dated.";
      throw errors.validation(message, { completedAt: message });
    }
    if (state.progress !== 100) {
      const message = "Set the finish date only when the task is completed.";
      throw errors.validation(message, { completedAt: message });
    }
    finishAt = new Date(input.completedAt);
    const problem = checkFinishInstant(finishAt, startAt, now);
    if (problem) throw errors.validation(problem, { completedAt: problem });
  }

  // Recurring tasks roll forward to the next occurrence instead of completing.
  let rolledForward = false;
  if (state.completes && recurrence && dueAt) {
    const next = nextOccurrence(dueAt, recurrence as Recurrence);
    const delta = next.getTime() - dueAt.getTime();
    data.dueAt = next;
    data.completedAt = null;
    data.progress = 0;
    data.reminderSentAt = null;
    data.completionRecordedAt = null;
    data.completionBackdated = false;
    if (reminderAt) data.reminderAt = new Date(reminderAt.getTime() + delta);
    rolledForward = true;
  } else if (input.progress !== undefined || input.completed !== undefined || finishAt) {
    data.completedAt = finishAt ?? state.completedAt;
    data.progress = state.progress;
    // Storage: when the finish was entered, and whether the user typed in a past date.
    if (finishAt) {
      data.completionRecordedAt = now;
      data.completionBackdated = true;
    } else if (state.completedAt === null) {
      data.completionRecordedAt = null;
      data.completionBackdated = false;
    } else if (state.completes) {
      data.completionRecordedAt = now;
      data.completionBackdated = false;
    }
  }

  const write = async (tx: Prisma.TransactionClient) => {
    if (Object.keys(data).length > 0) {
      await tx.task.update({ where: { id }, data });
    }

    if (input.checklist !== undefined) {
      await tx.checklistItem.deleteMany({ where: { taskId: id } });
      if (input.checklist.length > 0) {
        await tx.checklistItem.createMany({
          data: input.checklist.map((item, i) => ({
            taskId: id, title: item.title, done: rolledForward ? false : item.done, position: i,
          })),
        });
      }
    } else if (rolledForward) {
      await tx.checklistItem.updateMany({ where: { taskId: id }, data: { done: false } });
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
  };

  if (transaction) await write(transaction);
  else await prisma.$transaction(write);
  return getTask(userId, id, transaction);
}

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

/**
 * Returns reminders that are due and not yet sent, and marks them as sent in one step
 * so the same reminder is never delivered twice.
 */
export async function claimDueReminders(userId: string, now: Date = new Date()): Promise<Task[]> {
  const rows = await prisma.task.findMany({
    where: {
      userId,
      ...PERSONAL,
      deletedAt: null,
      archivedAt: null,
      completedAt: null,
      reminderAt: { lte: now },
      reminderSentAt: null,
    },
    include: taskInclude,
    take: 25,
  });
  // Claim each reminder with a conditional write. Only the request that changes reminderSentAt
  // from null returns the reminder, so two tabs reading at the same moment cannot both show it.
  const claimed: typeof rows = [];
  for (const row of rows) {
    const result = await prisma.task.updateMany({
      where: { id: row.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (result.count === 1) claimed.push(row);
  }
  return claimed.map(toTask);
}

/* ----- Dashboard queries. The client sends its own clock (see clientTimeSchema). ----- */

export interface ClientTime {
  now: Date;
  weekStart?: Date;
  /** Start of the client's local day. */
  dayStart: Date;
  /** Start of the client's next local day. */
  dayEnd: Date;
}

const LIVE: Prisma.TaskWhereInput = { ...PERSONAL, deletedAt: null, archivedAt: null, parentId: null, completedAt: null };

/** Open tasks that are overdue for this user's clock. See isOverdue for the rule. */
export async function listNeedsAttention(userId: string, time: ClientTime, take = 100, skip = 0): Promise<{ total: number; tasks: Task[] }> {
  const where: Prisma.TaskWhereInput = {
    ...LIVE,
    userId,
    dueAt: { not: null },
    OR: [
      { dueHasTime: true, dueAt: { lt: time.now } },
      { dueHasTime: false, dueAt: { lt: time.dayStart } },
    ],
  };
  const [total, rows] = await Promise.all([
    prisma.task.count({ where }),
    prisma.task.findMany({ where, include: taskInclude, orderBy: [{ dueAt: "asc" }, { position: "asc" }, { id: "asc" }], take, skip }),
  ]);
  // The where clause is the overdue rule (see isOverdue in features/tasks/completion.ts).
  return { total, tasks: rows.map(toTask) };
}

/**
 * Open tasks due today (local day) and later, plus tasks completed in the current local week.
 * Also ranks a bounded set of open tasks into the Do first order (issue #67).
 */
export async function getHomeSummary(userId: string, time: ClientTime) {
  const owned = { ...LIVE, userId };
  const todayWhere: Prisma.TaskWhereInput = { ...owned, dueAt: { gte: time.dayStart, lt: time.dayEnd } };
  const upcomingWhere: Prisma.TaskWhereInput = { ...owned, dueAt: { gte: time.dayEnd } };
  const weekStart = time.weekStart ?? new Date(time.now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const yearAgo = new Date(time.now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const completedWhere: Prisma.TaskWhereInput = {
    userId,
    ...PERSONAL,
    deletedAt: null,
    archivedAt: null,
    parentId: null,
    completedAt: { gte: weekStart, lte: time.now },
  };
  // Lateness history for the Do first order: finished tasks with a deadline from the last year.
  const historyWhere: Prisma.TaskWhereInput = {
    userId,
    ...PERSONAL,
    deletedAt: null,
    parentId: null,
    completedAt: { not: null, gte: yearAgo },
    dueAt: { not: null },
  };
  const attention = listNeedsAttention(userId, time, 3);

  const [todayTotal, todayRows, upcomingTotal, upcomingRows, completedTotal, completedRows, needs, openTotal, openRows, historyRows] =
    await Promise.all([
      prisma.task.count({ where: todayWhere }),
      prisma.task.findMany({ where: todayWhere, include: taskInclude, orderBy: [{ dueAt: "asc" }, { position: "asc" }], take: 5 }),
      prisma.task.count({ where: upcomingWhere }),
      prisma.task.findMany({ where: upcomingWhere, include: taskInclude, orderBy: [{ dueAt: "asc" }, { position: "asc" }], take: 3 }),
      prisma.task.count({ where: completedWhere }),
      prisma.task.findMany({ where: completedWhere, include: taskInclude, orderBy: { completedAt: "desc" }, take: 3 }),
      attention,
      prisma.task.count({ where: owned }),
      prisma.task.findMany({
        where: owned,
        select: { id: true, title: true, dueAt: true, dueHasTime: true, priority: true, completedAt: true },
        orderBy: [{ dueAt: "asc" }, { position: "asc" }, { id: "asc" }],
        take: 500,
      }),
      prisma.task.findMany({
        where: historyWhere,
        orderBy: [{ completedAt: "desc" }, { id: "asc" }], take: 2000,
        select: { title: true, dueAt: true, dueHasTime: true, completedAt: true },
      }),
    ]);

  const history = lateHistoryByType(historyRows);
  const ranked = rankDoFirst(
    openRows.map((task) => ({
      id: task.id,
      title: task.title,
      dueAt: task.dueAt ? new Date(task.dueAt) : null,
      dueHasTime: task.dueHasTime,
      priority: task.priority as Task["priority"],
      completedAt: task.completedAt ? new Date(task.completedAt) : null,
      lateness: latenessForTitle(task.title, history),
    })),
    time.now,
    time.dayStart,
  );

  const ids = ranked.slice(0, 3).map(({ task }) => task.id);
  const top = await prisma.task.findMany({ where: { ...owned, id: { in: ids } }, include: taskInclude });
  const byId = new Map(top.map((task) => [task.id, toTask(task)]));
  const doFirstTasks: Task[] = [];
  const reasons: Record<string, string> = {};
  for (const item of ranked.slice(0, 3)) {
    const task = byId.get(item.task.id);
    if (!task) continue;
    doFirstTasks.push(task);
    reasons[task.id] = item.reason;
  }

  return {
    doFirst: { total: openTotal, tasks: doFirstTasks, reasons },
    today: { total: todayTotal, tasks: todayRows.map(toTask) },
    needsAttention: { total: needs.total, tasks: needs.tasks.slice(0, 3) },
    upcoming: { total: upcomingTotal, tasks: upcomingRows.map(toTask) },
    recentlyCompleted: { total: completedTotal, tasks: completedRows.map(toTask) },
  };
}
