import { describe, expect, it } from "vitest";
import {
  BEFORE_START_FINISH_MESSAGE,
  FUTURE_FINISH_MESSAGE,
  checkFinishInstant,
  finishInstantForDay,
} from "@/features/tasks/backdating";

// Local-time fixtures so the tests hold in any timezone.
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const NOW = local(2026, 12, 8, 10, 0); // "today" is 8 Dec 2026
const START = local(2026, 12, 3, 9, 0); // started 3 Dec at 09:00

describe("checkFinishInstant", () => {
  it("accepts a finish between the start and now", () => {
    expect(checkFinishInstant(local(2026, 12, 6), START, NOW)).toBeNull();
    expect(checkFinishInstant(START, START, NOW)).toBeNull();
    expect(checkFinishInstant(NOW, START, NOW)).toBeNull();
  });

  it("rejects a finish after now", () => {
    expect(checkFinishInstant(local(2026, 12, 9), START, NOW)).toBe(FUTURE_FINISH_MESSAGE);
  });

  it("rejects a finish before the start", () => {
    expect(checkFinishInstant(local(2026, 12, 2, 23, 0), START, NOW)).toBe(BEFORE_START_FINISH_MESSAGE);
  });

  it("only checks the future when there is no start date", () => {
    expect(checkFinishInstant(local(2020, 1, 1), null, NOW)).toBeNull();
    expect(checkFinishInstant(local(2030, 1, 1), null, NOW)).toBe(FUTURE_FINISH_MESSAGE);
  });
});

describe("finishInstantForDay", () => {
  it("turns a later day into its local midnight", () => {
    const result = finishInstantForDay("2026-12-06", START, NOW);
    expect(result).toEqual({ at: local(2026, 12, 6) });
  });

  it("accepts today, at midnight, when the task has no start date", () => {
    expect(finishInstantForDay("2026-12-08", null, NOW)).toEqual({ at: local(2026, 12, 8) });
  });

  it("keeps a same-day finish after a start time that is later than midnight", () => {
    const startToday = local(2026, 12, 8, 7, 30);
    expect(finishInstantForDay("2026-12-08", startToday, NOW)).toEqual({ at: startToday });
  });

  it("rejects the day before the start day, even though its midnight is before the start", () => {
    expect(finishInstantForDay("2026-12-02", START, NOW)).toEqual({ error: BEFORE_START_FINISH_MESSAGE });
  });

  it("rejects tomorrow and later", () => {
    expect(finishInstantForDay("2026-12-09", START, NOW)).toEqual({ error: FUTURE_FINISH_MESSAGE });
  });

  it("rejects an empty or malformed day", () => {
    expect(finishInstantForDay("", START, NOW)).toEqual({ error: "Pick a valid date." });
    expect(finishInstantForDay("2026-13-45", START, NOW)).toEqual({ error: "Pick a valid date." });
    expect(finishInstantForDay("2026-02-31", null, NOW)).toEqual({ error: "Pick a valid date." });
  });
});
