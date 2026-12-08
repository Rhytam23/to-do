import { describe, expect, it } from "vitest";
import {
  MIN_RECORDS_FOR_OWN_HISTORY,
  buildForecasts,
  calendarDaysBetween,
  forecastFor,
  percentile,
  suggestedDeadlineGap,
  type ForecastRecord,
} from "@/features/tasks/forecast";

// Local-time fixtures so the tests hold in any timezone.
const day = (d: number) => new Date(2026, 10, d, 9);
const AS_OF = new Date(2026, 11, 8, 12);

function rec(typeKey: string, addedDay: number, doneDay: number | null, dueDay: number | null): ForecastRecord {
  return {
    typeKey,
    addedAt: day(addedDay),
    dueAt: dueDay === null ? null : day(dueDay),
    completedAt: doneDay === null ? null : day(doneDay),
  };
}

/** n completed records for one type, each taking `lag` days, all due `gap` days after entry. */
function series(typeKey: string, n: number, lag: number, gap: number): ForecastRecord[] {
  return Array.from({ length: n }, (_, i) => rec(typeKey, 1 + (i % 5), 1 + (i % 5) + lag, 1 + (i % 5) + gap));
}

describe("calendarDaysBetween", () => {
  it("counts a late-evening completion on the due day as the same day", () => {
    expect(calendarDaysBetween(new Date(2026, 10, 3, 9), new Date(2026, 10, 5, 23, 30))).toBe(2);
  });
});

describe("percentile", () => {
  it("uses nearest rank", () => {
    const sorted = [1, 2, 3, 4, 10];
    expect(percentile(sorted, 0.5)).toBe(3);
    expect(percentile(sorted, 0.8)).toBe(4);
  });
});

describe("buildForecasts", () => {
  it("ignores records completed after the as-of moment", () => {
    const records = [rec("a", 1, 3, 5), rec("a", 1, 40, 5)];
    const stats = buildForecasts(records, AS_OF).get("a");
    expect(stats?.count).toBe(1);
  });

  it("ignores unfinished tasks instead of treating them as done or late", () => {
    const records = [rec("a", 1, null, 2), rec("a", 1, 2, 2)];
    const stats = buildForecasts(records, AS_OF).get("a");
    expect(stats?.count).toBe(1);
    expect(stats?.lateShare).toBe(0);
  });

  it("reports the share of completions after the due date", () => {
    const records = [rec("a", 1, 3, 2), rec("a", 1, 2, 2), rec("a", 1, 1, 2), rec("a", 1, 4, 2)];
    expect(buildForecasts(records, AS_OF).get("a")?.lateShare).toBe(0.5);
  });

  it("uses only the type's own history once it has enough records", () => {
    const records = series("a", MIN_RECORDS_FOR_OWN_HISTORY, 2, 4);
    expect(buildForecasts(records, AS_OF).get("a")?.ownHistory).toBe(true);
  });

  it("does not trust a type with too few records", () => {
    const records = series("a", MIN_RECORDS_FOR_OWN_HISTORY - 1, 2, 4);
    expect(buildForecasts(records, AS_OF).get("a")?.ownHistory).toBe(false);
  });
});

describe("forecastFor", () => {
  it("falls back to the pooled history for a new task type", () => {
    const records = [...series("a", 12, 2, 4), rec("new", 1, 3, 5)];
    const forecasts = buildForecasts(records, AS_OF);
    const f = forecastFor("new", forecasts);
    expect(f?.ownHistory).toBe(false);
    expect(f?.typeKey).toBe("new");
  });

  it("returns null when there is no history at all", () => {
    expect(forecastFor("x", buildForecasts([], AS_OF))).toBeNull();
  });
});

describe("suggestedDeadlineGap", () => {
  it("suggests a longer gap when the 80th percentile is past the current one", () => {
    const stats = buildForecasts(series("a", 12, 6, 4), AS_OF).get("a")!;
    expect(suggestedDeadlineGap(stats, 4)).toBe(6);
  });

  it("suggests nothing when the current gap already covers 80% of past finishes", () => {
    const stats = buildForecasts(series("a", 12, 2, 4), AS_OF).get("a")!;
    expect(suggestedDeadlineGap(stats, 4)).toBeNull();
  });

  it("suggests nothing for a type without its own history", () => {
    const stats = buildForecasts(series("a", 3, 6, 4), AS_OF).get("a")!;
    expect(suggestedDeadlineGap(stats, 1)).toBeNull();
  });
});
