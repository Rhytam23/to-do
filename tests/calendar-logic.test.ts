import { describe, expect, it } from "vitest";
import {
  addDays,
  dayKey,
  groupByDay,
  inRange,
  monthGrid,
  monthGridRange,
  monthRange,
  startOfWeek,
  weekDays,
  weekRange,
} from "@/features/calendar/buckets";
import { describePlanned, summarizePlanned } from "@/features/calendar/completion";

// Local-time constructors keep these tests correct in any timezone.
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe("week bucketing (Monday start)", () => {
  it("starts the week on Monday, so a Sunday belongs to the week that began six days earlier", () => {
    // 2026-12-06 is a Sunday.
    expect(dayKey(startOfWeek(at(2026, 12, 6, 15)))).toBe("2026-11-30");
    // Monday itself starts its own week.
    expect(dayKey(startOfWeek(at(2026, 11, 30, 9)))).toBe("2026-11-30");
  });

  it("puts Sunday 23:59 and Monday 00:00 in different weeks", () => {
    const sundayLate = at(2026, 12, 6, 23, 59);
    const mondayEarly = at(2026, 12, 7, 0, 0);
    expect(dayKey(startOfWeek(sundayLate))).toBe("2026-11-30");
    expect(dayKey(startOfWeek(mondayEarly))).toBe("2026-12-07");
  });

  it("returns seven consecutive days from Monday", () => {
    const days = weekDays(startOfWeek(at(2026, 12, 2)));
    expect(days.map(dayKey)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });

  it("has an exclusive end at the next Monday", () => {
    const range = weekRange(at(2026, 12, 2));
    expect(dayKey(range.start)).toBe("2026-11-30");
    expect(dayKey(range.end)).toBe("2026-12-07");
    expect(inRange(at(2026, 12, 6, 23, 59), range)).toBe(true);
    expect(inRange(at(2026, 12, 7, 0, 0), range)).toBe(false);
  });
});

describe("month bucketing and boundaries", () => {
  it("treats Jan 31 and Feb 1 as different months", () => {
    const jan = monthRange(at(2026, 1, 31, 12));
    expect(inRange(at(2026, 1, 31, 23, 59), jan)).toBe(true);
    expect(inRange(at(2026, 2, 1, 0, 0), jan)).toBe(false);
    const feb = monthRange(at(2026, 2, 1));
    expect(dayKey(feb.start)).toBe("2026-02-01");
    expect(dayKey(feb.end)).toBe("2026-03-01");
  });

  it("covers a leap February", () => {
    const feb = monthRange(at(2028, 2, 10));
    expect(dayKey(feb.end)).toBe("2028-03-01");
  });

  it("builds a six-week grid that starts on a Monday and covers the whole month", () => {
    const grid = monthGrid(at(2026, 12, 15));
    expect(grid).toHaveLength(42);
    expect(grid[0].getDay()).toBe(1);
    expect(dayKey(grid[0])).toBe("2026-11-30");
    expect(dayKey(grid[41])).toBe("2027-01-10");
    const range = monthGridRange(at(2026, 12, 15));
    expect(dayKey(range.end)).toBe("2027-01-11");
  });
});

describe("day stepping", () => {
  it("steps by calendar days, not 24 hours, so DST days stay on midnight", () => {
    const next = addDays(at(2026, 3, 28), 1);
    expect(next.getHours()).toBe(0);
    expect(dayKey(next)).toBe("2026-03-29");
  });
});

describe("groupByDay", () => {
  it("groups by the local day and skips missing or invalid instants", () => {
    const items = [
      { id: "a", at: at(2026, 12, 6, 23, 59).toISOString() },
      { id: "b", at: at(2026, 12, 7, 0, 0).toISOString() },
      { id: "c", at: null },
      { id: "d", at: "not a date" },
    ];
    const groups = groupByDay(items, (i) => i.at);
    expect([...groups.keys()].sort()).toEqual(["2026-12-06", "2026-12-07"]);
    expect(groups.get("2026-12-06")?.map((i) => i.id)).toEqual(["a"]);
  });
});

describe("planned vs done", () => {
  const week = weekRange(at(2026, 12, 2));
  const iso = (d: Date) => d.toISOString();

  it("counts planned tasks due in the bucket and how many have completedAt set", () => {
    const tasks = [
      { dueAt: iso(at(2026, 12, 1, 9)), completedAt: iso(at(2026, 12, 1, 10)) },
      { dueAt: iso(at(2026, 12, 2, 9)), completedAt: null },
      { dueAt: iso(at(2026, 12, 6, 23, 59)), completedAt: iso(at(2026, 12, 7, 8)) },
      { dueAt: iso(at(2026, 12, 3, 9)), completedAt: null },
    ];
    expect(summarizePlanned(tasks, week)).toEqual({ planned: 4, done: 2 });
  });

  it("ignores tasks due just outside the bucket, even when completed", () => {
    const tasks = [
      { dueAt: iso(at(2026, 11, 29, 23, 59)), completedAt: iso(at(2026, 11, 29, 23, 59)) },
      { dueAt: iso(at(2026, 12, 7, 0, 0)), completedAt: null },
      { dueAt: null, completedAt: iso(at(2026, 12, 2)) },
    ];
    expect(summarizePlanned(tasks, week)).toEqual({ planned: 0, done: 0 });
  });

  it("counts a task done after its due day as done (completedAt set at any time)", () => {
    const tasks = [{ dueAt: iso(at(2026, 12, 2, 9)), completedAt: iso(at(2027, 1, 20)) }];
    expect(summarizePlanned(tasks, week)).toEqual({ planned: 1, done: 1 });
  });

  it("describes the summary in plain words", () => {
    expect(describePlanned({ planned: 4, done: 3 }, "this week")).toBe("3 of 4 planned tasks done this week");
    expect(describePlanned({ planned: 1, done: 0 }, "today")).toBe("0 of 1 planned task done today");
    expect(describePlanned({ planned: 0, done: 0 }, "today")).toBe("No tasks planned today");
  });
});
