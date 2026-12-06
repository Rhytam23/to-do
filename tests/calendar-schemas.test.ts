import { describe, expect, it } from "vitest";
import { eventCreateSchema, eventUpdateSchema, parseRange, rangeSchema, taskEventSchema } from "@/types/calendar-schemas";
import { targetsSchema } from "@/types/analytics-schemas";

const DAY = 24 * 60 * 60 * 1000;
const base = Date.UTC(2026, 11, 1);

describe("range query", () => {
  it("accepts a range up to 400 days", () => {
    const from = new Date(base).toISOString();
    const to = new Date(base + 400 * DAY).toISOString();
    expect(rangeSchema.safeParse({ from, to }).success).toBe(true);
  });

  it("rejects a range longer than 400 days", () => {
    const from = new Date(base).toISOString();
    const to = new Date(base + 400 * DAY + 1).toISOString();
    expect(rangeSchema.safeParse({ from, to }).success).toBe(false);
  });

  it("rejects an empty or reversed range and bad dates", () => {
    const t = new Date(base).toISOString();
    expect(rangeSchema.safeParse({ from: t, to: t }).success).toBe(false);
    expect(rangeSchema.safeParse({ from: t, to: new Date(base - DAY).toISOString() }).success).toBe(false);
    expect(rangeSchema.safeParse({ from: "nope", to: t }).success).toBe(false);
  });

  it("parseRange returns Date objects", () => {
    const params = new URLSearchParams({
      from: new Date(base).toISOString(),
      to: new Date(base + DAY).toISOString(),
    });
    const range = parseRange(params);
    expect(range.from.getTime()).toBe(base);
    expect(range.to.getTime()).toBe(base + DAY);
  });
});

describe("event input", () => {
  const start = "2026-12-06T09:00:00.000Z";
  const later = "2026-12-06T10:00:00.000Z";

  it("requires a title and a start, and allows a missing end", () => {
    expect(eventCreateSchema.safeParse({ title: "Focus", startsAt: start }).success).toBe(true);
    expect(eventCreateSchema.safeParse({ title: "  ", startsAt: start }).success).toBe(false);
    expect(eventCreateSchema.safeParse({ title: "Focus" }).success).toBe(false);
  });

  it("rejects an end that is not after the start", () => {
    expect(eventCreateSchema.safeParse({ title: "x", startsAt: later, endsAt: start }).success).toBe(false);
    expect(eventCreateSchema.safeParse({ title: "x", startsAt: start, endsAt: start }).success).toBe(false);
    expect(eventCreateSchema.safeParse({ title: "x", startsAt: start, endsAt: later }).success).toBe(true);
  });

  it("checks the end on update only when both values are sent, and rejects an empty patch", () => {
    expect(eventUpdateSchema.safeParse({}).success).toBe(false);
    expect(eventUpdateSchema.safeParse({ endsAt: null }).success).toBe(true);
    expect(eventUpdateSchema.safeParse({ startsAt: later, endsAt: start }).success).toBe(false);
  });

  it("applies the same end rule to put-on-calendar input", () => {
    expect(taskEventSchema.safeParse({ startsAt: start }).success).toBe(true);
    expect(taskEventSchema.safeParse({ startsAt: later, endsAt: start }).success).toBe(false);
  });
});

describe("analytics targets", () => {
  it("accepts integers from 1 to 1000 and null to clear", () => {
    expect(targetsSchema.safeParse({ weeklyTarget: 5, monthlyTarget: null }).success).toBe(true);
    expect(targetsSchema.safeParse({ weeklyTarget: 1000 }).success).toBe(true);
  });

  it("rejects zero, negatives, fractions, and values above 1000", () => {
    expect(targetsSchema.safeParse({ weeklyTarget: 0 }).success).toBe(false);
    expect(targetsSchema.safeParse({ monthlyTarget: -3 }).success).toBe(false);
    expect(targetsSchema.safeParse({ weeklyTarget: 2.5 }).success).toBe(false);
    expect(targetsSchema.safeParse({ monthlyTarget: 1001 }).success).toBe(false);
  });

  it("needs at least one key", () => {
    expect(targetsSchema.safeParse({}).success).toBe(false);
  });
});
