/*
 * Suggested priority when none is chosen (issue #61). Pure rule: no database or React.
 *
 * Only days left and whether the task is overdue are used. Forecast data (#60) is not used yet.
 * The suggestion never overrides an explicit priority; the caller decides when to show it.
 */

import type { Priority } from "@/types/task";
import { Temporal } from "@js-temporal/polyfill";
import { isOverdue } from "./completion";

/** The local calendar day ("YYYY-MM-DD") of an instant in a zone. */
function dayIn(instant: Date, zone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime()).toZonedDateTimeISO(zone).toPlainDate().toString();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Due within this many days (and not later than that) suggests high. */
export const HIGH_WITHIN_DAYS = 2;
/** Due within this many days suggests medium. Later than this suggests low. */
export const MEDIUM_WITHIN_DAYS = 7;

/**
 * Rule strengths, between 0 and 1. These are fixed, not probabilities. Overdue is the strongest
 * signal; a task due far away is the weakest.
 */
export const PRIORITY_CONFIDENCE = { overdue: 0.9, high: 0.7, medium: 0.6, low: 0.5 } as const;

export interface PrioritySuggestion {
  priority: Priority;
  /** Rule strength, 0 to 1. Not a probability. */
  confidence: number;
  /** Shown to the user, for example "High, because it's due in 2 days." */
  reason: string;
}

/**
 * Suggests a priority from the due date. Returns null for a task with no due date, which keeps the
 * default. `dayStart` is the start of the client's local day, so the server never guesses the timezone.
 */
export function suggestPriority(
  task: { dueAt: Date | null; dueHasTime: boolean },
  now: Date,
  dayStart: Date,
  zone?: string,
): PrioritySuggestion | null {
  if (!task.dueAt) return null;

  if (isOverdue({ dueAt: task.dueAt, dueHasTime: task.dueHasTime, completedAt: null }, now, dayStart)) {
    return { priority: "high", confidence: PRIORITY_CONFIDENCE.overdue, reason: "High, because it's overdue." };
  }

  // Whole calendar days from today to the due day. With a zone (the server), days are counted in
  // the user's zone; without one (the browser), in the browser's own clock.
  const daysLeft = zone
    ? Temporal.PlainDate.from(dayIn(task.dueAt, zone)).since(Temporal.PlainDate.from(dayIn(dayStart, zone))).days
    : Math.round(
        (new Date(task.dueAt.getFullYear(), task.dueAt.getMonth(), task.dueAt.getDate()).getTime() - dayStart.getTime()) /
          DAY_MS,
      );

  const when =
    daysLeft <= 0 ? "due today" : daysLeft === 1 ? "due tomorrow" : `due in ${daysLeft} days`;

  if (daysLeft <= HIGH_WITHIN_DAYS)
    return { priority: "high", confidence: PRIORITY_CONFIDENCE.high, reason: `High, because it's ${when}.` };
  if (daysLeft <= MEDIUM_WITHIN_DAYS)
    return { priority: "medium", confidence: PRIORITY_CONFIDENCE.medium, reason: `Medium, because it's ${when}.` };
  return { priority: "low", confidence: PRIORITY_CONFIDENCE.low, reason: `Low, because it's ${when}.` };
}
