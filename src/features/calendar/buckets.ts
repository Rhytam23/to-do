/*
 * Local-clock bucketing for days, weeks (Monday start) and months.
 * The server does not know the user's timezone, so every function here uses the
 * browser's local clock (getFullYear/getMonth/getDate). No database or React imports,
 * so every rule can be unit-tested.
 *
 * Day, week and month starts are always local midnight. Stepping uses calendar
 * arithmetic (Date constructor with day overflow), never +24h, so DST changes do
 * not move a bucket boundary.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for an instant, in local time. Used as a stable bucket key. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of the day that contains `d`. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Local midnight `n` calendar days after the day that contains `d` (n may be negative). */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Monday 00:00 local of the week that contains `d`. Sunday belongs to the week that started six days earlier. */
export function startOfWeek(d: Date): Date {
  const daysSinceMonday = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysSinceMonday);
}

/** First day of the month that contains `d`, at local midnight. */
export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** First day of the month `n` months away from the month that contains `d`. */
export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

/** Half-open range [start, end). An instant t is inside when start <= t < end. */
export interface Range {
  start: Date;
  end: Date;
}

export function weekRange(anchor: Date): Range {
  const start = startOfWeek(anchor);
  return { start, end: addDays(start, 7) };
}

export function monthRange(anchor: Date): Range {
  const start = startOfMonth(anchor);
  return { start, end: addMonths(start, 1) };
}

/** Seven local days starting on `weekStart` (expected to be a Monday). */
export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** Six full weeks (42 days) that cover the month grid of `anchor`, starting on a Monday. */
export function monthGrid(anchor: Date): Date[] {
  const first = startOfWeek(startOfMonth(anchor));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

/** The range of days a month grid covers: [first cell, day after last cell). */
export function monthGridRange(anchor: Date): Range {
  const days = monthGrid(anchor);
  return { start: days[0], end: addDays(days[days.length - 1], 1) };
}

export function toInstant(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** True when `value` lies inside [range.start, range.end). Null or invalid values are outside. */
export function inRange(value: string | Date | null | undefined, range: Range): boolean {
  if (value === null || value === undefined) return false;
  const t = toInstant(value).getTime();
  if (Number.isNaN(t)) return false;
  return t >= range.start.getTime() && t < range.end.getTime();
}

/** Groups items by the local day of their instant. Items without a valid instant are skipped. */
export function groupByDay<T>(items: readonly T[], at: (item: T) => string | Date | null | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const value = at(item);
    if (value === null || value === undefined) continue;
    const instant = toInstant(value);
    if (Number.isNaN(instant.getTime())) continue;
    const key = dayKey(instant);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
