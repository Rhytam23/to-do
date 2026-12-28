import { expect, it } from "vitest";
import { midnightInZone } from "@/features/recurrence/zoned";
import { nextOccurrence } from "@/features/recurrence/recurrence";
import { deadlineFor } from "@/features/tasks/completion";

it("preserves the first of the month across a UTC month boundary", () => {
  const zone = "Asia/Kolkata";
  expect(nextOccurrence(midnightInZone("2026-03-01", zone), "monthly", zone))
    .toEqual(midnightInZone("2026-04-01", zone));
});
it("uses the next local midnight for both DST transitions", () => {
  const zone = "America/Los_Angeles";
  for (const [day, hours] of [["2026-03-08", 23], ["2026-11-01", 25]] as const) {
    const start = midnightInZone(day, zone);
    expect(start.toISOString().slice(0, 10)).toBe(day);
    expect(deadlineFor(start, false, zone).getTime() + 1 - start.getTime()).toBe(hours * 3_600_000);
  }
});
