import { clientTimeSchema } from "@/types/schemas";
import type { ClientTime } from "@/services/task.service";
import { startOfWeek } from "@/features/calendar/buckets";
import { startOfDay } from "./views";

/**
 * Builds the clock the client sends to dashboard endpoints. The browser knows the local
 * timezone; the server does not, so "today" and "overdue" are computed from these values.
 */
export function clientTimeQuery(now: Date = new Date()): string {
  const dayStart = startOfDay(now);
  const dayEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1);
  const sp = new URLSearchParams({
    now: now.toISOString(),
    weekStart: startOfWeek(now).toISOString(),
    dayStart: dayStart.toISOString(),
    dayEnd: dayEnd.toISOString(),
  });
  return `?${sp.toString()}`;
}

/** Parses and checks the clock from a request's query string. Throws a ZodError on bad input. */
export function parseClientTime(params: URLSearchParams): ClientTime {
  const parsed = clientTimeSchema.parse({
    weekStart: params.get("weekStart") ?? undefined,
    now: params.get("now") ?? "",
    dayStart: params.get("dayStart") ?? "",
    dayEnd: params.get("dayEnd") ?? "",
  });
  return {
    now: new Date(parsed.now),
    weekStart: parsed.weekStart ? new Date(parsed.weekStart) : undefined,
    dayStart: new Date(parsed.dayStart),
    dayEnd: new Date(parsed.dayEnd),
  };
}
