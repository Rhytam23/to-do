/*
 * Do first ranking (issue #67). Pure: no database, clock or React.
 *
 * Order, most important first:
 * 1. Overdue tasks, then tasks with fewer whole days left. Tasks with no deadline go last.
 * 2. The explicit priority (high, medium, low). Ranking never changes the stored priority.
 * 3. How often this task type finished late, more often first.
 * 4. The earlier deadline, then the title, so equal tasks keep a stable order.
 *
 * A task type is its normalized title, the same key repeated entries use (issue #58). History
 * comes only from finished tasks with a due date; unfinished tasks are never counted.
 */

import type { Priority } from "@/types/task";
import { completionLabel, isOverdue } from "./completion";
import { normalizeTitle } from "./repeat";
import { startOfDay } from "./views";

const DAY_MS = 24 * 60 * 60 * 1000;

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** Finished tasks of one type. `late` counts only tasks that finished after their deadline. */
export interface LatenessHistory {
  completed: number;
  late: number;
}

export interface RankableTask {
  id: string;
  title: string;
  dueAt: Date | null;
  dueHasTime: boolean;
  priority: Priority;
  /** Completed tasks are left out of the ranking. */
  completedAt?: Date | null;
  /** History for this task's type, or null when the type has no finished tasks. */
  lateness?: LatenessHistory | null;
}

export interface RankedTask<T extends RankableTask> {
  task: T;
  /** Position in the Do first order, starting at 1. */
  rank: number;
  /** Short explanation, for example "Due in 2 days; usually late". */
  reason: string;
  overdue: boolean;
  /** Whole calendar days from the given day start to the due day. Null when undated. */
  daysLeft: number | null;
  /** 0 to 1, or null when this task type has no history. */
  lateRate: number | null;
}

interface RankedEntry<T extends RankableTask> {
  task: T;
  overdue: boolean;
  daysLeft: number | null;
  lateRate: number | null;
}

/**
 * Orders open tasks into a Do first order. `now` and `dayStart` come from the caller, so the
 * function never reads the clock. `dayStart` is the start of the user's local day; it defaults
 * to the start of `now`'s local day.
 */
export function rankDoFirst<T extends RankableTask>(
  tasks: readonly T[],
  now: Date,
  dayStart: Date = startOfDay(now),
): RankedTask<T>[] {
  const entries: RankedEntry<T>[] = [];

  for (const task of tasks) {
    if (task.completedAt) continue;
    entries.push({
      task,
      overdue: isOverdue({ dueAt: task.dueAt, dueHasTime: task.dueHasTime, completedAt: null }, now, dayStart),
      daysLeft: task.dueAt ? wholeDaysLeft(dayStart, task.dueAt) : null,
      lateRate: lateRateOf(task.lateness),
    });
  }

  entries.sort(compareEntries);

  return entries.map((entry, index) => ({
    ...entry,
    rank: index + 1,
    reason: reasonFor(entry),
  }));
}

/** Builds history from finished tasks. Undated and unfinished tasks are ignored. */
export function lateHistoryByType(completed: readonly CompletedTaskLike[]): Map<string, LatenessHistory> {
  const byType = new Map<string, LatenessHistory>();

  for (const task of completed) {
    if (!task.completedAt || !task.dueAt) continue;
    const key = normalizeTitle(task.title);
    if (!key) continue;

    const history = byType.get(key) ?? { completed: 0, late: 0 };
    history.completed += 1;
    if (completionLabel(task.completedAt, task.dueAt, task.dueHasTime, task.timeZone) === "late") history.late += 1;
    byType.set(key, history);
  }

  return byType;
}

export interface CompletedTaskLike {
  timeZone?: string | null;
  title: string;
  dueAt: Date | null;
  dueHasTime: boolean;
  completedAt: Date | null;
}

/** The history for a title, or null when that task type has never finished. */
export function latenessForTitle(
  title: string,
  history: ReadonlyMap<string, LatenessHistory>,
): LatenessHistory | null {
  return history.get(normalizeTitle(title)) ?? null;
}

/** Whole calendar days from the start of a day to the due day. */
function wholeDaysLeft(dayStart: Date, dueAt: Date): number {
  const dueDay = new Date(dueAt.getFullYear(), dueAt.getMonth(), dueAt.getDate());
  return Math.round((dueDay.getTime() - dayStart.getTime()) / DAY_MS);
}

/** 0 to 1. Invalid history (negative, or more late than completed) is clamped. */
function lateRateOf(history: LatenessHistory | null | undefined): number | null {
  if (!history || history.completed <= 0) return null;
  const late = Math.min(Math.max(0, history.late), history.completed);
  return late / history.completed;
}

function compareEntries<T extends RankableTask>(a: RankedEntry<T>, b: RankedEntry<T>): number {
  if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;

  const days = compareDaysLeft(a.daysLeft, b.daysLeft);
  if (days !== 0) return days;

  const priority = PRIORITY_RANK[a.task.priority] - PRIORITY_RANK[b.task.priority];
  if (priority !== 0) return priority;

  // A type with no history has no lateness term, so it counts as zero rather than last.
  const lateness = (b.lateRate ?? 0) - (a.lateRate ?? 0);
  if (lateness !== 0) return lateness;

  // Ties: the earlier deadline, then the title, then the id for identical titles.
  if (a.task.dueAt && b.task.dueAt) {
    const deadline = a.task.dueAt.getTime() - b.task.dueAt.getTime();
    if (deadline !== 0) return deadline;
  }
  if (a.task.title !== b.task.title) return a.task.title < b.task.title ? -1 : 1;
  if (a.task.id !== b.task.id) return a.task.id < b.task.id ? -1 : 1;
  return 0;
}

/** A deadline always sorts before no deadline. */
function compareDaysLeft(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

function reasonFor<T extends RankableTask>(entry: RankedEntry<T>): string {
  const parts = [duePhrase(entry.overdue, entry.daysLeft)];
  if (entry.task.priority === "high") parts.push("high priority");

  const lateness = latenessPhrase(entry.task.lateness);
  if (lateness) parts.push(lateness);

  return parts.join("; ");
}

function duePhrase(overdue: boolean, daysLeft: number | null): string {
  if (daysLeft === null) return "No deadline";
  if (overdue) {
    if (daysLeft < 0) {
      const days = -daysLeft;
      return `Overdue by ${days} ${days === 1 ? "day" : "days"}`;
    }
    return "Overdue";
  }
  if (daysLeft <= 0) return "Due today";
  if (daysLeft === 1) return "Due tomorrow";
  return `Due in ${daysLeft} days`;
}

function latenessPhrase(history: LatenessHistory | null | undefined): string | null {
  if (!history || history.completed <= 0 || history.late <= 0) return null;
  if (history.completed === 1) return "late last time";
  return history.late * 2 >= history.completed ? "usually late" : "sometimes late";
}
