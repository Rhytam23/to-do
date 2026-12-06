/*
 * Planned vs done, for the planning calendar.
 *
 * Metric (stated in the PR text):
 * - planned = personal, non-archived, top-level tasks whose due date (dueAt) falls
 *   inside the bucket (a local day or a local Monday-start week).
 * - done = of those planned tasks, the ones with completedAt set. completedAt counts
 *   whenever it was set, even after the bucket ends.
 * Tasks outside the bucket are never counted, whatever their completion state.
 */
import { inRange, type Range } from "./buckets";

export interface PlannableTask {
  dueAt: string | Date | null;
  completedAt: string | Date | null;
}

export interface PlanSummary {
  planned: number;
  done: number;
}

/** Counts planned and done tasks whose due date is inside `range`. */
export function summarizePlanned(tasks: readonly PlannableTask[], range: Range): PlanSummary {
  let planned = 0;
  let done = 0;
  for (const task of tasks) {
    if (!inRange(task.dueAt, range)) continue;
    planned += 1;
    if (task.completedAt !== null && task.completedAt !== undefined) done += 1;
  }
  return { planned, done };
}

/** Human-readable line such as "3 of 4 planned tasks done this week". */
export function describePlanned(summary: PlanSummary, period: string): string {
  if (summary.planned === 0) return `No tasks planned ${period}`;
  const noun = summary.planned === 1 ? "task" : "tasks";
  return `${summary.done} of ${summary.planned} planned ${noun} done ${period}`;
}
