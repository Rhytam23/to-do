/*
 * Back-entered finish dates (issue #57). Pure rules: no database or React.
 *
 * A finish date can be any day from the start date up to today. The server only sees
 * instants, so the browser turns a chosen day into an instant (finishInstantForDay) and the
 * server checks that instant (checkFinishInstant). Both use the same messages.
 */

import { toDateInput } from "@/lib/dates";

export const FUTURE_FINISH_MESSAGE = "The finish date can't be in the future.";
export const BEFORE_START_FINISH_MESSAGE = "The finish date can't be before the start date.";

/** Returns an error message, or null when the instant is a valid finish time. */
export function checkFinishInstant(finishAt: Date, startAt: Date | null, now: Date): string | null {
  if (finishAt.getTime() > now.getTime()) return FUTURE_FINISH_MESSAGE;
  if (startAt && finishAt.getTime() < startAt.getTime()) return BEFORE_START_FINISH_MESSAGE;
  return null;
}

/**
 * Turns a chosen calendar day ("YYYY-MM-DD", local) into a finish instant.
 * - A day after the start day becomes local midnight of that day.
 * - The start day itself becomes the start time when that is later than midnight, so a task
 *   started at 15:00 and finished the same day is not rejected.
 * - A day before the start day is rejected, even though its midnight is earlier than the start.
 */
export function finishInstantForDay(
  day: string,
  startAt: Date | null,
  now: Date,
): { at: Date } | { error: string } {
  const invalid = { error: "Pick a valid date." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return invalid;
  const [y, m, d] = day.split("-").map(Number);
  const midnight = new Date(y, m - 1, d);
  // Reject days that JavaScript would roll over, such as 2026-02-31.
  if (midnight.getFullYear() !== y || midnight.getMonth() !== m - 1 || midnight.getDate() !== d) return invalid;

  if (startAt && day < toDateInput(startAt.toISOString())) return { error: BEFORE_START_FINISH_MESSAGE };

  const at = startAt && startAt.getTime() > midnight.getTime() ? startAt : midnight;
  const problem = checkFinishInstant(at, startAt, now);
  return problem ? { error: problem } : { at };
}
