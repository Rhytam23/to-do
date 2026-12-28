import { advanceSchedule } from "./zoned";
import type { Recurrence } from "@/types/task";

/**
 * Returns the next due date after `from` for a recurrence rule.
 * Monthly/yearly clamp to the last valid day (Jan 31 -> Feb 28/29) instead of overflowing.
 * Pure: no I/O and no hidden clock, so it is easy to test.
 */
export function nextOccurrence(from: Date, rule: Recurrence, zone?: string | null): Date {
  if (zone) return advanceSchedule(from, rule, zone);
  const next = new Date(from.getTime());
  switch (rule) {
    case "daily":
      next.setDate(next.getDate() + 1);
      return next;
    case "weekly":
      next.setDate(next.getDate() + 7);
      return next;
    case "monthly":
      return addMonthsClamped(next, 1);
    case "yearly":
      return addMonthsClamped(next, 12);
  }
}

function addMonthsClamped(date: Date, months: number): Date {
  const day = date.getDate();
  const target = new Date(date.getTime());
  target.setDate(1);
  target.setMonth(target.getMonth() + months);
  const daysInTarget = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, daysInTarget));
  return target;
}

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
};
