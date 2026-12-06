import { z } from "zod";

const target = z.number().int("Target must be a whole number.").min(1, "Target must be at least 1.").max(1000, "Target must be 1000 or less.").nullable();

/** PATCH /api/analytics/targets. Send null to clear a target. At least one key is required. */
export const targetsSchema = z
  .object({ weeklyTarget: target, monthlyTarget: target })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export type TargetsInput = z.infer<typeof targetsSchema>;
