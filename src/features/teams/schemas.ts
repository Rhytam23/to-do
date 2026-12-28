import { zoneSchema } from "@/types/schemas";
import { z } from "zod";
import { PRIORITIES } from "@/types/task";
import { PHASE_STATUSES } from "./phases";

const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid date and time.");

const teamName = z.string().trim().min(1, "Team name is required.").max(80, "Team name must be 80 characters or fewer.");

export const teamCreateSchema = z.object({
  name: teamName,
  description: z.string().trim().max(500, "Description must be 500 characters or fewer.").optional(),
});

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

const taskTitle = z.string().trim().min(1, "Title is required.").max(200, "Title must be 200 characters or fewer.");
const taskNotes = z.string().max(5000, "Notes must be 5000 characters or fewer.");
const assigneeId = z.string().min(1, "Choose who this task is for.");

/** Team tasks take only these fields. Projects, categories, tags and recurrence stay personal. */
export const teamTaskCreateSchema = z.object({
  timeZone: zoneSchema.optional(),
  title: taskTitle,
  notes: taskNotes.optional(),
  dueAt: isoDateTime.nullable().optional(),
  dueHasTime: z.boolean().optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId,
});

export const teamTaskUpdateSchema = z
  .object({
    title: taskTitle.optional(),
    notes: taskNotes.nullable().optional(),
    dueAt: isoDateTime.nullable().optional(),
    dueHasTime: z.boolean().optional(),
    priority: z.enum(PRIORITIES).optional(),
    assigneeId: assigneeId.optional(),
    progress: z.number().int("Progress must be a whole number.").min(0).max(100).optional(),
    completed: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

const phaseName = z.string().trim().min(1, "Phase name is required.").max(80, "Phase name must be 80 characters or fewer.");
const phaseStatus = z.enum(PHASE_STATUSES);

export const phaseCreateSchema = z.object({
  name: phaseName,
  targetDate: isoDateTime.nullable().optional(),
  status: phaseStatus.optional(),
});

export const phaseUpdateSchema = z
  .object({
    name: phaseName.optional(),
    targetDate: isoDateTime.nullable().optional(),
    status: phaseStatus.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const phaseReorderSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Nothing to reorder.").max(100),
});

export type TeamCreateInput = z.infer<typeof teamCreateSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
export type TeamTaskCreateInput = z.infer<typeof teamTaskCreateSchema>;
export type TeamTaskUpdateInput = z.infer<typeof teamTaskUpdateSchema>;
export type PhaseCreateInput = z.infer<typeof phaseCreateSchema>;
export type PhaseUpdateInput = z.infer<typeof phaseUpdateSchema>;

export const verificationSchema = z.object({
  code: z.string().trim().toLowerCase().regex(/^[a-f0-9]{16}$/, "Enter the 16-character code.").optional(),
}).strict();
