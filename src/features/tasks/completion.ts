/*
 * Pure rules for progress, completion, overdue and the on-time label.
 * No database or React here, so every rule can be unit-tested.
 */

import { dayDeadline } from "../recurrence/zoned";

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export interface CompletionInput {
  progress?: number;
  completed?: boolean;
}

export interface CompletionState {
  progress: number;
  completedAt: Date | null;
  /** True when this update completes the task (the caller decides whether to roll a recurring task forward). */
  completes: boolean;
}

/**
 * Works out progress and completedAt after an update.
 * Rules:
 * - progress 100 completes the task; anything below 100 reopens it.
 * - completed: true sets progress to 100 (unless it is already completed).
 * - completed: false reopens the task and caps progress at 99.
 */
export function resolveCompletion(
  existing: { progress: number; completedAt: Date | null },
  input: CompletionInput,
  now: Date,
): CompletionState {
  if (input.progress !== undefined) {
    const progress = clampProgress(input.progress);
    if (progress === 100) {
      const completedAt = existing.completedAt ?? now;
      return { progress, completedAt, completes: existing.completedAt === null };
    }
    return { progress, completedAt: null, completes: false };
  }

  if (input.completed === true) {
    if (existing.completedAt) {
      return { progress: 100, completedAt: existing.completedAt, completes: false };
    }
    return { progress: 100, completedAt: now, completes: true };
  }

  if (input.completed === false) {
    return { progress: Math.min(clampProgress(existing.progress), 99), completedAt: null, completes: false };
  }

  return { progress: clampProgress(existing.progress), completedAt: existing.completedAt, completes: false };
}

/** Deadline of a task. Timed tasks: their time. Date-only tasks (stored at 00:00 local): the end of that day. */
export function deadlineFor(dueAt: Date, dueHasTime: boolean, zone?: string | null): Date {
  if (dueHasTime) return dueAt;
  // Date-only tasks are stored at 00:00 local time, so their deadline is the end of that day.
  if (zone) return dayDeadline(dueAt, zone);
  return new Date(dueAt.getFullYear(), dueAt.getMonth(), dueAt.getDate() + 1, 0, 0, 0, -1);
}

/** "on_time" or "late" for a completed task with a due date. Null otherwise. Derived, never stored. */
export function completionLabel(
  completedAt: Date | null,
  dueAt: Date | null,
  dueHasTime: boolean,
  zone?: string | null,
): "on_time" | "late" | null {
  if (!completedAt || !dueAt) return null;
  return completedAt.getTime() <= deadlineFor(dueAt, dueHasTime, zone).getTime() ? "on_time" : "late";
}

/**
 * Overdue rule. Timed tasks are overdue once their time passes.
 * Date-only tasks (stored at 00:00 local) are overdue only from the start of the next local day.
 * `dayStart` is the start of the client's local day, so the server never guesses the timezone.
 */
export function isOverdue(
  task: { dueAt: Date | null; dueHasTime: boolean; completedAt: Date | null },
  now: Date,
  dayStart: Date,
): boolean {
  if (!task.dueAt || task.completedAt) return false;
  if (task.dueHasTime) return task.dueAt.getTime() < now.getTime();
  return task.dueAt.getTime() < dayStart.getTime();
}
