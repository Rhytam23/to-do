import { z } from "zod";

/** Largest range a calendar or analytics request may cover. */
export const MAX_RANGE_DAYS = 400;
export const MAX_ROWS = 5000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Accepts any string Date can parse (ISO strings from the browser). */
export const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid date and time.");

/** Query for ranged reads: from (inclusive) and to (exclusive). */
export const rangeSchema = z
  .object({ from: isoDateTime, to: isoDateTime })
  .refine((v) => Date.parse(v.to) > Date.parse(v.from), { message: "'to' must be after 'from'.", path: ["to"] })
  .refine((v) => Date.parse(v.to) - Date.parse(v.from) <= MAX_RANGE_DAYS * DAY_MS, {
    message: `The range can be at most ${MAX_RANGE_DAYS} days.`,
    path: ["to"],
  });

export type RangeQuery = z.infer<typeof rangeSchema>;

const eventTitle = z.string().trim().min(1, "Title is required.").max(200, "Title must be 200 characters or fewer.");

const eventFields = {
  title: eventTitle,
  startsAt: isoDateTime,
  endsAt: isoDateTime.nullable(),
  allDay: z.boolean(),
  taskId: z.string().min(1).nullable(),
};

/** Rejects an end that is not after the start. Only checked when both values are present. */
const endAfterStart = {
  message: "End must be after the start.",
  path: ["endsAt"],
};

function isValidSpan(v: { startsAt?: string; endsAt?: string | null }): boolean {
  if (!v.startsAt || !v.endsAt) return true;
  return Date.parse(v.endsAt) > Date.parse(v.startsAt);
}

export const eventCreateSchema = z
  .object({
    title: eventFields.title,
    startsAt: eventFields.startsAt,
    endsAt: eventFields.endsAt.optional(),
    allDay: eventFields.allDay.optional(),
    taskId: eventFields.taskId.optional(),
  })
  .refine(isValidSpan, endAfterStart);

export const eventUpdateSchema = z
  .object({
    title: eventFields.title,
    startsAt: eventFields.startsAt,
    endsAt: eventFields.endsAt,
    allDay: eventFields.allDay,
    taskId: eventFields.taskId,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.")
  .refine(isValidSpan, endAfterStart);

/** Body for POST /api/calendar/tasks/[taskId]/event. The title defaults to the task title. */
export const taskEventSchema = z
  .object({
    title: eventTitle.optional(),
    startsAt: eventFields.startsAt,
    endsAt: eventFields.endsAt.optional(),
    allDay: eventFields.allDay.optional(),
  })
  .refine(isValidSpan, endAfterStart);

export type EventCreateInput = z.infer<typeof eventCreateSchema>;
export type EventUpdateInput = z.infer<typeof eventUpdateSchema>;
export type TaskEventInput = z.infer<typeof taskEventSchema>;

/** Reads and checks `from` and `to` from a query string. Throws a ZodError on bad input. */
export function parseRange(params: URLSearchParams): { from: Date; to: Date } {
  const parsed = rangeSchema.parse({ from: params.get("from") ?? "", to: params.get("to") ?? "" });
  return { from: new Date(parsed.from), to: new Date(parsed.to) };
}
