import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lateHistoryByType, latenessForTitle, rankDoFirst } from "@/features/tasks/do-first";
import type { Task } from "@/types/task";
import { taskInclude, toTask } from "./row";
import { PERSONAL } from "./access";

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
        select: { title: true, dueAt: true, dueHasTime: true, completedAt: true, timeZone: true },
      }),
    ]);

  const repeatTotal = await prisma.taskOccurrence.count({
    where: { task: { ...owned, completedAt: undefined }, completedAt: { gte: weekStart, lte: time.now } },
  });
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
    weeklyTotal: completedTotal + repeatTotal,
    recentlyCompleted: { total: completedTotal, tasks: completedRows.map(toTask) },
  };
}
