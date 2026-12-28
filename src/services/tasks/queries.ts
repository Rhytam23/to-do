import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { normalizeTitle, summarizeRepeats, type RepeatSummary } from "@/features/tasks/repeat";
import { truncateList } from "@/features/tasks/truncate";
import type { Task, TaskQuery } from "@/types/task";
import { taskInclude, toTask, type TaskRow } from "./row";
import { PERSONAL } from "./access";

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
