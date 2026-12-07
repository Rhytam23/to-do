import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { repeatQuerySchema } from "@/types/schemas";
import { findRepeatSummary } from "@/services/task.service";

/** GET /api/tasks/similar?title=... Earlier tasks with the same title, for the repeat hint (#58). */
export const GET = route(async (req) => {
  const user = await requireUser();
  const { title } = repeatQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const summary = await findRepeatSummary(user.id, title);
  // Only the fields the hint needs. Dates are not sent.
  return json({
    summary: summary
      ? {
          count: summary.count,
          lastDoneDaysAgo: summary.lastDoneDaysAgo,
          priority: summary.priority,
          deadlineGapDays: summary.deadlineGapDays,
        }
      : null,
  });
});
