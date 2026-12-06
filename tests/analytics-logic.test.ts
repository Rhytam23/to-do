import { describe, expect, it } from "vitest";
import { monthRange, weekRange } from "@/features/calendar/buckets";
import { barWidth, countIn, cumulativeSeries, linePoints, monthSummary, percentOf } from "@/features/analytics/analytics";

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const iso = (d: Date) => d.toISOString();

describe("percentages", () => {
  it("rounds against the target and does not cap the real value", () => {
    expect(percentOf(3, 4)).toBe(75);
    expect(percentOf(6, 4)).toBe(150);
    expect(percentOf(0, 4)).toBe(0);
  });

  it("returns null when there is no usable target", () => {
    expect(percentOf(3, null)).toBeNull();
    expect(percentOf(3, undefined)).toBeNull();
    expect(percentOf(3, 0)).toBeNull();
  });

  it("caps only the visual bar width between 0 and 100", () => {
    expect(barWidth(150)).toBe(100);
    expect(barWidth(100)).toBe(100);
    expect(barWidth(42)).toBe(42);
    expect(barWidth(-5)).toBe(0);
    expect(barWidth(null)).toBe(0);
    expect(barWidth(Number.NaN)).toBe(0);
  });
});

describe("weekly and monthly totals", () => {
  const completions = [
    iso(at(2026, 11, 29, 23, 59)), // Sunday, previous week
    iso(at(2026, 11, 30, 0, 0)), // Monday, week of Nov 30
    iso(at(2026, 12, 6, 23, 59)), // Sunday, same week
    iso(at(2026, 12, 7, 0, 0)), // Monday, next week
  ];

  it("counts completions inside a Monday-start week", () => {
    expect(countIn(completions, weekRange(at(2026, 12, 2)))).toBe(2);
    expect(countIn(completions, weekRange(at(2026, 12, 7)))).toBe(1);
  });

  it("sums each week's contribution to the month total", () => {
    // Only Dec 6 23:59 and Dec 7 00:00 fall in December; Nov 29 and Nov 30 belong to November.
    const summary = monthSummary(completions, at(2026, 12, 15));
    expect(summary.total).toBe(2);
    expect(summary.weeks.reduce((sum, w) => sum + w.count, 0)).toBe(summary.total);
  });

  it("splits a week that straddles two months between the months it touches", () => {
    // Week of Mon 2026-12-28 runs into January 2027.
    const instants = [
      iso(at(2026, 12, 28, 10)), // Dec 28, December
      iso(at(2026, 12, 31, 18)), // Dec 31, December
      iso(at(2027, 1, 1, 9)), // Jan 1, January
      iso(at(2027, 1, 3, 9)), // Jan 3, January, same week
    ];
    const dec = monthSummary(instants, at(2026, 12, 10));
    const jan = monthSummary(instants, at(2027, 1, 10));
    expect(dec.total).toBe(2);
    expect(jan.total).toBe(2);
    const decWeek = dec.weeks.find((w) => w.weekStart.getDate() === 28 && w.weekStart.getMonth() === 11);
    const janWeek = jan.weeks.find((w) => w.weekStart.getDate() === 28 && w.weekStart.getMonth() === 11);
    expect(decWeek?.count).toBe(2);
    expect(janWeek?.count).toBe(2);
  });

  it("places Jan 31 in January and Feb 1 in February", () => {
    const instants = [iso(at(2026, 1, 31, 23, 59)), iso(at(2026, 2, 1, 0, 0))];
    expect(monthSummary(instants, at(2026, 1, 1)).total).toBe(1);
    expect(monthSummary(instants, at(2026, 2, 1)).total).toBe(1);
    expect(monthRange(at(2026, 2, 1)).start.getDate()).toBe(1);
  });
});

describe("cumulative series", () => {
  it("returns one point per local day with a running total", () => {
    const range = { start: at(2026, 12, 1), end: at(2026, 12, 5) };
    const instants = [iso(at(2026, 12, 1, 8)), iso(at(2026, 12, 1, 20)), iso(at(2026, 12, 3, 12)), iso(at(2026, 12, 5, 0))];
    const series = cumulativeSeries(instants, range);
    expect(series.map((p) => p.date)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(series.map((p) => p.count)).toEqual([2, 0, 1, 0]);
    expect(series.map((p) => p.cumulative)).toEqual([2, 2, 3, 3]);
  });

  it("never decreases", () => {
    const range = monthRange(at(2026, 12, 1));
    const instants = [iso(at(2026, 12, 9, 9)), iso(at(2026, 12, 20, 9)), iso(at(2026, 12, 20, 10))];
    const values = cumulativeSeries(instants, range).map((p) => p.cumulative);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    expect(values[values.length - 1]).toBe(3);
  });

  it("ignores completions outside the range", () => {
    const range = { start: at(2026, 12, 1), end: at(2026, 12, 2) };
    const series = cumulativeSeries([iso(at(2026, 11, 30, 23)), iso(at(2026, 12, 2, 0))], range);
    expect(series).toHaveLength(1);
    expect(series[0].cumulative).toBe(0);
  });
});

describe("chart points", () => {
  it("scales values to the box and clamps to the maximum", () => {
    expect(linePoints([0, 5, 10], 100, 50, 10)).toBe("0,50 50,25 100,0");
    expect(linePoints([20], 100, 50, 10)).toBe("50,0");
    expect(linePoints([], 100, 50, 10)).toBe("");
  });
});
