/*
 * Pure logic for completion analytics: percentages, weekly and monthly totals and the
 * cumulative series behind the chart. The client does all bucketing on its local clock.
 *
 * Month rule: each completion counts toward the month of its own local date. A week that
 * straddles two months is listed under both months, and each month only counts its own days.
 */
import { addDays, addMonths, dayKey, inRange, startOfMonth, startOfWeek, toInstant, type Range } from "@/features/calendar/buckets";

/**
 * Percentage of a target, rounded to a whole number. Not capped: 150 means 150%.
 * Returns null when there is no usable target (null or below 1).
 */
export function percentOf(done: number, target: number | null | undefined): number | null {
  if (target === null || target === undefined || target < 1) return null;
  return Math.round((done / target) * 100);
}

/** Width for a progress bar, 0 to 100. Values above 100% are capped visually only. */
export function barWidth(percent: number | null): number {
  if (percent === null || !Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, percent));
}

/** Completions whose instant falls inside `range`. */
export function countIn(instants: readonly (string | Date)[], range: Range): number {
  let count = 0;
  for (const value of instants) if (inRange(value, range)) count += 1;
  return count;
}

export interface WeekContribution {
  /** Monday 00:00 local of the week. */
  weekStart: Date;
  /** Completions from this month that fall in this week. */
  count: number;
}

export interface MonthSummary {
  monthStart: Date;
  monthEnd: Date;
  total: number;
  /** Weeks that touch this month, oldest first. Their counts add up to `total`. */
  weeks: WeekContribution[];
}

export function monthSummary(instants: readonly (string | Date)[], monthAnchor: Date): MonthSummary {
  const monthStart = startOfMonth(monthAnchor);
  const monthEnd = addMonths(monthStart, 1);
  const weeks: WeekContribution[] = [];
  let total = 0;

  for (let weekStart = startOfWeek(monthStart); weekStart < monthEnd; weekStart = addDays(weekStart, 7)) {
    const weekEnd = addDays(weekStart, 7);
    const from = weekStart < monthStart ? monthStart : weekStart;
    const to = weekEnd > monthEnd ? monthEnd : weekEnd;
    const count = countIn(instants, { start: from, end: to });
    total += count;
    weeks.push({ weekStart, count });
  }
  return { monthStart, monthEnd, total, weeks };
}

export interface CumulativePoint {
  /** "YYYY-MM-DD" local day. */
  date: string;
  /** Completions on that day. */
  count: number;
  /** Running total from the start of the range through this day. */
  cumulative: number;
}

/** One point per local day in [start, end), with a running total. */
export function cumulativeSeries(instants: readonly (string | Date)[], range: Range): CumulativePoint[] {
  const perDay = new Map<string, number>();
  for (const value of instants) {
    if (!inRange(value, range)) continue;
    const key = dayKey(toInstant(value));
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }

  const points: CumulativePoint[] = [];
  let running = 0;
  for (let day = range.start; day < range.end; day = addDays(day, 1)) {
    const key = dayKey(day);
    const count = perDay.get(key) ?? 0;
    running += count;
    points.push({ date: key, count, cumulative: running });
  }
  return points;
}

/**
 * SVG polyline points for a series of values. x spreads the values across the width,
 * y is scaled so `maxValue` sits at the top. Used by the inline chart.
 */
export function linePoints(values: readonly number[], width: number, height: number, maxValue: number): string {
  if (values.length === 0) return "";
  const top = Math.max(1, maxValue);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = values.length > 1 ? i * step : width / 2;
      const y = height - (Math.min(v, top) / top) * height;
      return `${round(x)},${round(y)}`;
    })
    .join(" ");
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
