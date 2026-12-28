import { Temporal } from "@js-temporal/polyfill";
import type { Recurrence } from "@/types/task";

export function midnightInZone(day: string, zone: string) {
  return new Date(Temporal.PlainDate.from(day).toZonedDateTime(zone).epochMilliseconds);
}

const period = { daily: { days: 1 }, weekly: { weeks: 1 }, monthly: { months: 1 }, yearly: { years: 1 } };

export function advanceSchedule(date: Date, rule: Recurrence, zone: string) {
  const local = Temporal.Instant.fromEpochMilliseconds(date.getTime()).toZonedDateTimeISO(zone);
  return new Date(local.add(period[rule]).epochMilliseconds);
}

export function dayDeadline(date: Date, zone: string) {
  const local = Temporal.Instant.fromEpochMilliseconds(date.getTime()).toZonedDateTimeISO(zone);
  return new Date(local.add({ days: 1 }).startOfDay().epochMilliseconds - 1);
}
