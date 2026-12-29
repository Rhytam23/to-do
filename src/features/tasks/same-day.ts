/*
 * Same-day duplicates (issue #145). Pure rules: no database, no clock.
 *
 * A task title may be completed once per local day. "Local" is the user's own time zone,
 * so the server never guesses where the user is.
 */

import { Temporal } from "@js-temporal/polyfill";
import { midnightInZone } from "@/features/recurrence/zoned";

/** Trimmed, lower-cased, inner whitespace collapsed. Matching uses this key. */
export function normaliseTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The local calendar day ("YYYY-MM-DD") of an instant in the given zone. */
export function localDay(instant: Date, zone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime()).toZonedDateTimeISO(zone).toPlainDate().toString();
}

/** [start, end) of a local calendar day in the zone, as instants. */
export function dayWindow(day: string, zone: string): { start: Date; end: Date } {
  const next = Temporal.PlainDate.from(day).add({ days: 1 }).toString();
  return { start: midnightInZone(day, zone), end: midnightInZone(next, zone) };
}

export function duplicateMessage(title: string): string {
  return `You already completed "${title.trim()}" today. Try again on another day.`;
}
