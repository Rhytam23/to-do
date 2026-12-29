import { describe, expect, it } from "vitest";
import { HIGH_WITHIN_DAYS, MEDIUM_WITHIN_DAYS, PRIORITY_CONFIDENCE, suggestPriority } from "@/features/tasks/priority-suggestion";
import { midnightInZone } from "@/features/recurrence/zoned";

// Local-time fixtures so the tests hold in any timezone. "Today" is 8 Dec 2026.
const DAY_START = new Date(2026, 11, 8);
const NOW = new Date(2026, 11, 8, 10, 0);
const dateOnly = (y: number, m: number, d: number) => ({ dueAt: new Date(y, m - 1, d), dueHasTime: false });
const timed = (y: number, m: number, d: number, h: number, min = 0) => ({
  dueAt: new Date(y, m - 1, d, h, min),
  dueHasTime: true,
});

describe("suggestPriority", () => {
  it("suggests nothing for a task with no due date", () => {
    expect(suggestPriority({ dueAt: null, dueHasTime: false }, NOW, DAY_START)).toBeNull();
  });

  it("suggests high for an overdue timed task, and says so", () => {
    expect(suggestPriority(timed(2026, 12, 8, 9), NOW, DAY_START)).toEqual({
      priority: "high",
      confidence: PRIORITY_CONFIDENCE.overdue,
      reason: "High, because it's overdue.",
    });
  });

  it("suggests high for a date-only task due yesterday", () => {
    expect(suggestPriority(dateOnly(2026, 12, 7), NOW, DAY_START)?.priority).toBe("high");
  });

  it("treats a date-only task due today as due today, not overdue", () => {
    expect(suggestPriority(dateOnly(2026, 12, 8), NOW, DAY_START)).toEqual({
      priority: "high",
      confidence: PRIORITY_CONFIDENCE.high,
      reason: "High, because it's due today.",
    });
  });

  it("suggests high for tomorrow, and says so", () => {
    expect(suggestPriority(dateOnly(2026, 12, 9), NOW, DAY_START)).toEqual({
      priority: "high",
      confidence: PRIORITY_CONFIDENCE.high,
      reason: "High, because it's due tomorrow.",
    });
  });

  it("uses the thresholds at the boundaries: 2 days is high, 3 is medium, 7 is medium, 8 is low", () => {
    expect(HIGH_WITHIN_DAYS).toBe(2);
    expect(MEDIUM_WITHIN_DAYS).toBe(7);
    expect(suggestPriority(dateOnly(2026, 12, 10), NOW, DAY_START)).toEqual({
      priority: "high",
      confidence: PRIORITY_CONFIDENCE.high,
      reason: "High, because it's due in 2 days.",
    });
    expect(suggestPriority(dateOnly(2026, 12, 11), NOW, DAY_START)).toEqual({
      priority: "medium",
      confidence: PRIORITY_CONFIDENCE.medium,
      reason: "Medium, because it's due in 3 days.",
    });
    expect(suggestPriority(dateOnly(2026, 12, 15), NOW, DAY_START)).toEqual({
      priority: "medium",
      confidence: PRIORITY_CONFIDENCE.medium,
      reason: "Medium, because it's due in 7 days.",
    });
    expect(suggestPriority(dateOnly(2026, 12, 16), NOW, DAY_START)).toEqual({
      priority: "low",
      confidence: PRIORITY_CONFIDENCE.low,
      reason: "Low, because it's due in 8 days.",
    });
  });

  it("counts calendar days, so a timed task later today is due today even before its time", () => {
    expect(suggestPriority(timed(2026, 12, 8, 18), NOW, DAY_START)).toEqual({
      priority: "high",
      confidence: PRIORITY_CONFIDENCE.high,
      reason: "High, because it's due today.",
    });
  });

  it("is a pure function: the same inputs give the same output", () => {
    const a = suggestPriority(dateOnly(2026, 12, 12), NOW, DAY_START);
    const b = suggestPriority(dateOnly(2026, 12, 12), NOW, DAY_START);
    expect(a).toEqual(b);
  });
});

describe("suggestPriority in a named zone (server)", () => {
  // Same instants, three zones: the answer must follow the user's zone, not the machine's clock.
  for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kolkata"]) {
    it(`counts days in ${zone}`, () => {
      const dayStart = midnightInZone("2026-12-08", zone);
      const now = new Date(dayStart.getTime() + 10 * 60 * 60 * 1000);
      const dueAt = midnightInZone("2026-12-10", zone); // date-only: midnight in the zone
      expect(suggestPriority({ dueAt, dueHasTime: false }, now, dayStart, zone)).toEqual({
        priority: "high",
        confidence: PRIORITY_CONFIDENCE.high,
        reason: "High, because it's due in 2 days.",
      });
    });
  }
});

describe("suggestPriority confidence (#153)", () => {
  const dayStart = new Date(2026, 11, 8); // local midnight, 8 Dec 2026
  const now = new Date(2026, 11, 8, 10, 0);
  const inDays = (n: number) => new Date(2026, 11, 8 + n, 12, 0);

  it("gives the strongest confidence to an overdue task, and the weakest to a far-off one", () => {
    expect(suggestPriority({ dueAt: new Date(2026, 11, 7, 12, 0), dueHasTime: true }, now, dayStart)?.confidence).toBe(
      PRIORITY_CONFIDENCE.overdue,
    );
    expect(suggestPriority({ dueAt: inDays(20), dueHasTime: true }, now, dayStart)?.confidence).toBe(PRIORITY_CONFIDENCE.low);
  });

  it("uses the high, medium and low bands for the matching distances", () => {
    expect(suggestPriority({ dueAt: inDays(1), dueHasTime: true }, now, dayStart)?.confidence).toBe(PRIORITY_CONFIDENCE.high);
    expect(suggestPriority({ dueAt: inDays(5), dueHasTime: true }, now, dayStart)?.confidence).toBe(PRIORITY_CONFIDENCE.medium);
    expect(PRIORITY_CONFIDENCE.overdue).toBeGreaterThan(PRIORITY_CONFIDENCE.high);
    expect(PRIORITY_CONFIDENCE.high).toBeGreaterThan(PRIORITY_CONFIDENCE.medium);
    expect(PRIORITY_CONFIDENCE.medium).toBeGreaterThan(PRIORITY_CONFIDENCE.low);
  });

  it("keeps the same priority and reason as before", () => {
    expect(suggestPriority({ dueAt: inDays(1), dueHasTime: true }, now, dayStart)).toMatchObject({
      priority: "high",
      confidence: PRIORITY_CONFIDENCE.high,
      reason: "High, because it's due tomorrow.",
    });
  });
});
