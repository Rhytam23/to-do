/*
 * Date-only helpers for the roadmap and team task due dates. Pure, so they can be tested.
 * A date picked in the browser is stored as local midnight, matching date-only tasks.
 */

import { pad } from "@/lib/dates";

/** ISO instant to a value for <input type="date"> in the viewer's local time zone. */
export function toDateInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A value from <input type="date"> to an ISO instant at local midnight. Empty input gives null. */
export function fromDateInputValue(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const local = new Date(y, m - 1, d);
  return local.toISOString();
}

/** Short human date for display, e.g. "12 Jan 2027". Empty for null. */
export function formatDay(iso: string | null, timeZone?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { timeZone: timeZone ?? undefined, day: "numeric", month: "short", year: "numeric" });
}
