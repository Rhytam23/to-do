import { describe, expect, it } from "vitest";
import { dayWindow, duplicateMessage, localDay, normaliseTitle } from "@/features/tasks/same-day";

describe("normaliseTitle", () => {
  it("ignores case, outer spaces and repeated inner spaces", () => {
    expect(normaliseTitle("  Buy   Groceries, Fruits and Vegetables ")).toBe("buy groceries, fruits and vegetables");
  });

  it("keeps different words different", () => {
    expect(normaliseTitle("Buy groceries")).not.toBe(normaliseTitle("Buy groceries today"));
  });
});

describe("localDay and dayWindow", () => {
  it("uses the user's zone, not UTC: 23:30 in New York on 5 Dec is 6 Dec in UTC", () => {
    const instant = new Date("2026-12-06T04:30:00.000Z"); // 23:30 on 5 Dec in New York (UTC-5)
    expect(localDay(instant, "America/New_York")).toBe("2026-12-05");
    expect(localDay(instant, "UTC")).toBe("2026-12-06");
  });

  it("gives a 24 hour window that starts at local midnight and ends at the next local midnight", () => {
    const { start, end } = dayWindow("2026-12-05", "America/New_York");
    expect(start.toISOString()).toBe("2026-12-05T05:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-06T05:00:00.000Z");
  });

  it("the same local day is one window, the next day is another", () => {
    const zone = "Asia/Kolkata";
    const morning = new Date("2026-12-05T03:00:00.000Z"); // 08:30 IST, 5 Dec
    const evening = new Date("2026-12-05T17:00:00.000Z"); // 22:30 IST, 5 Dec
    const nextDay = new Date("2026-12-05T19:00:00.000Z"); // 00:30 IST, 6 Dec
    const day5 = dayWindow(localDay(morning, zone), zone);
    expect(evening.getTime() >= day5.start.getTime() && evening.getTime() < day5.end.getTime()).toBe(true);
    expect(nextDay.getTime() >= day5.end.getTime()).toBe(true);
  });
});

describe("duplicateMessage", () => {
  it("names the task and asks for another day", () => {
    expect(duplicateMessage("  Buy groceries  ")).toBe('You already completed "Buy groceries" today. Try again on another day.');
  });
});
