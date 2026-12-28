import { z } from "zod";
import { PRIORITIES, RECURRENCES } from "./task";

/** Accepts any string that Date can parse (ISO strings from the browser). */
const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid date and time.");

const title = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(200, "Title must be 200 characters or fewer.");

const tagName = z.string().trim().min(1).max(40, "Tags must be 40 characters or fewer.");

const checklistItem = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, "Checklist items cannot be empty.").max(200),
  done: z.boolean(),
});

export const zoneSchema = z.string().min(1).max(100).refine((timeZone) => {
  try { new Intl.DateTimeFormat("en", { timeZone }); return true; }
  catch { return false; }
}, "Unknown time zone.");

const taskFields = {
  timeZone: zoneSchema,
  title,
  notes: z.string().max(5000, "Notes must be 5000 characters or fewer.").nullable(),
  projectId: z.string().min(1).nullable(),
  parentId: z.string().min(1).nullable(),
  dueAt: isoDateTime.nullable(),
  dueHasTime: z.boolean(),
  startAt: isoDateTime.nullable(),
  priority: z.enum(PRIORITIES),
  recurrence: z.enum(RECURRENCES).nullable(),
  reminderAt: isoDateTime.nullable(),
  tags: z.array(tagName).max(20, "Use at most 20 tags."),
  checklist: z.array(checklistItem).max(100, "Use at most 100 checklist items."),
  categoryId: z.string().min(1).nullable(),
};

export const taskCreateSchema = z.object({
  timeZone: zoneSchema.optional(),
  title,
  notes: taskFields.notes.optional(),
  projectId: taskFields.projectId.optional(),
  parentId: taskFields.parentId.optional(),
  dueAt: taskFields.dueAt.optional(),
  dueHasTime: taskFields.dueHasTime.optional(),
  startAt: taskFields.startAt.optional(),
  priority: taskFields.priority.optional(),
  recurrence: taskFields.recurrence.optional(),
  reminderAt: taskFields.reminderAt.optional(),
  tags: taskFields.tags.optional(),
  checklist: taskFields.checklist.optional(),
  categoryId: taskFields.categoryId.optional(),
});

export const taskUpdateSchema = z
  .object(taskFields)
  .partial()
  .extend({
    undoOccurrence: isoDateTime.optional(),
    completed: z.boolean().optional(),
    /** Back-entered finish date (issue #57). Only with a completing update. */
    completedAt: isoDateTime.optional(),
    progress: z.number().int("Progress must be a whole number.").min(0).max(100).optional(),
    archived: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

/** Query for GET /api/tasks/similar: the title the user is typing (issue #58). */
export const repeatQuerySchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200),
});

export const reorderSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(1000),
});

export const taskQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).optional(),
  status: z.enum(["open", "completed"]).optional(),
  projectId: z.string().optional(),
  q: z.string().max(200).optional(),
  priority: z.enum(PRIORITIES).optional(),
  tag: z.string().max(40).optional(),
  dueFrom: isoDateTime.optional(),
  dueTo: isoDateTime.optional(),
  overdueNow: isoDateTime.optional(),
  overdueDayStart: isoDateTime.optional(),
  noDue: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
  sort: z.enum(["manual", "due", "priority", "created", "title"]).optional(),
  archived: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
  categoryId: z.string().min(1).max(64).optional(),
}).refine((q) => Boolean(q.overdueNow) === Boolean(q.overdueDayStart), "Send both overdue clock values.");

/**
 * Client clock for "overdue" and "today". The server never guesses the user's timezone.
 * dayStart and dayEnd are the start of the client's local day and of the next one.
 */
export const clientTimeSchema = z.object({
  now: isoDateTime,
  weekStart: isoDateTime.optional(),
  dayStart: isoDateTime,
  dayEnd: isoDateTime,
});

export const projectSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(60, "Name must be 60 characters or fewer."),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value like #6366f1.")
    .optional(),
});

export const signupSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer.")
    .refine((v) => new TextEncoder().encode(v).length <= 72, "Password must be 72 bytes or fewer (about 72 English letters)."),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "This reset link is invalid."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer.")
    .refine((v) => new TextEncoder().encode(v).length <= 72, "Password must be 72 bytes or fewer (about 72 English letters)."),
});

/** DELETE /api/me body. Password confirms account deletion. */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Password is required."),
});

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;

export const reminderAckSchema = z.object({
  lease: z.uuid(),
  ids: z.array(z.string().min(1).max(64)).min(1).max(25),
});
