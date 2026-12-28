import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import type { AnalyticsResponse, AnalyticsTargets } from "@/types/analytics";
import type { TargetsInput } from "@/types/analytics-schemas";
import { MAX_ROWS } from "@/types/calendar-schemas";

/*
 * Completion analytics. Counts personal, top-level, non-archived, non-deleted tasks by
 * completedAt. The server returns raw instants; the client buckets them by local week and month.
 */

export async function getAnalytics(userId: string, range: { from: Date; to: Date }): Promise<AnalyticsResponse> {
  const [user, rows, occurrences] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { weeklyTarget: true, monthlyTarget: true },
    }),
    prisma.task.findMany({
      where: {
        userId,
        teamId: null,
        deletedAt: null,
        archivedAt: null,
        parentId: null,
        completedAt: { gte: range.from, lt: range.to },
      },
      orderBy: { completedAt: "asc" },
      select: { completedAt: true },
      take: MAX_ROWS + 1,
    }),
    prisma.taskOccurrence.findMany({
      where: {
        completedAt: { gte: range.from, lt: range.to },
        task: { userId, teamId: null, parentId: null, deletedAt: null, archivedAt: null },
      },
      select: { completedAt: true },
      take: MAX_ROWS + 1,
    }),
  ]);
  if (!user) throw errors.notFound("User");
  if (rows.length + occurrences.length > MAX_ROWS) {
    throw errors.validation("Too many completed tasks in this range. Choose a shorter range.");
  }
  return {
    weeklyTarget: user.weeklyTarget,
    monthlyTarget: user.monthlyTarget,
    completedAt: [...rows, ...occurrences].flatMap((r) => (r.completedAt ? [r.completedAt.toISOString()] : [])).sort(),
  };
}

/** Saves the user's targets. Only keys present in the input change; null clears a target. */
export async function updateTargets(userId: string, input: TargetsInput): Promise<AnalyticsTargets> {
  const data: { weeklyTarget?: number | null; monthlyTarget?: number | null } = {};
  if (input.weeklyTarget !== undefined) data.weeklyTarget = input.weeklyTarget;
  if (input.monthlyTarget !== undefined) data.monthlyTarget = input.monthlyTarget;
  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: { weeklyTarget: true, monthlyTarget: true },
  });
  return { weeklyTarget: user.weeklyTarget, monthlyTarget: user.monthlyTarget };
}
