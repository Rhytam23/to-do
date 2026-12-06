import { z } from "zod";

/** Custom categories. A task has at most one. Names are unique per user, ignoring case. */

export const CATEGORY_NAME_MAX = 40;
export const CATEGORY_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#ec4899", "#14b8a6", "#8b5cf6"];

const categoryName = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(CATEGORY_NAME_MAX, `Name must be ${CATEGORY_NAME_MAX} characters or fewer.`);

const categoryColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value like #6366f1.")
  .transform((c) => c.toLowerCase());

export const categoryCreateSchema = z.object({
  name: categoryName,
  color: categoryColor.optional(),
});

export const categoryUpdateSchema = z
  .object({
    name: categoryName.optional(),
    color: categoryColor.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
