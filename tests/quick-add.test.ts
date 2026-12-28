import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "@/features/quick-add/parse";

// Wednesday 2026-12-02 10:00 local time.
const now = new Date(2026, 11, 2, 10, 0, 0);

describe("parseQuickAdd", () => {
  describe("schedule parsing (#114)", () => {
    it.each([
      "2026-02-30", "2026-00-05", "2026-13-01", "April 31", "Jan 0", "Feb 29, 2027",
      "Marching 5", "Maybe 3", "13pm", "0am", "11:60 pm", "13:30 pm", "25:05pm", "24:00",
    ])("leaves %s in the title without scheduling it", (token) => {
      const title = `Review ${token}`;
      expect(parseQuickAdd(title, now)).toMatchObject({ title, dueAt: null, dueHasTime: false });
    });

    it("does not turn an impossible date with a time into a task due today", () => {
      expect(parseQuickAdd("Call 2026-02-30 at 5pm !high", now)).toMatchObject({
        title: "Call 2026-02-30 at 5pm", dueAt: null, dueHasTime: false, priority: "high",
      });
    });

    it("keeps the valid date when the time is invalid", () => {
      expect(parseQuickAdd("Call tomorrow 13:65pm", now)).toMatchObject({
        title: "Call 13:65pm", dueAt: new Date(2026, 11, 3), dueHasTime: false,
      });
    });

    it("keeps a person's name before a time and removes only the matched token", () => {
      expect(parseQuickAdd("Call May 4:30 pm", now)).toMatchObject({
        title: "Call May", dueAt: new Date(2026, 11, 2, 16, 30),
      });
      expect(parseQuickAdd("Review abc5pm 5pm", now).title).toBe("Review abc5pm");
    });

    it("respects explicit years and preserves the local time", () => {
      expect(parseQuickAdd("Meet Dec 5 2027 at 9am", now)).toMatchObject({
        title: "Meet", dueAt: new Date(2027, 11, 5, 9), dueHasTime: true,
      });
      expect(parseQuickAdd("Meet February 29th, 2024", now).dueAt).toEqual(new Date(2024, 1, 29));
      expect(parseQuickAdd("Plan Sept. 3", now).dueAt).toEqual(new Date(2027, 8, 3));
      expect(parseQuickAdd("Plan 2028-02-29 23:59", now).dueAt).toEqual(new Date(2028, 1, 29, 23, 59));
    });

    it("finds the next leap day even across a non-leap century", () => {
      expect(parseQuickAdd("Meet Feb 29", now).dueAt).toEqual(new Date(2028, 1, 29));
      expect(parseQuickAdd("Meet Feb 29", new Date(2096, 2, 1)).dueAt).toEqual(new Date(2104, 1, 29));
    });

    it.each([["day", "daily"], ["daily", "daily"], ["week", "weekly"], ["month", "monthly"], ["year", "yearly"]])(
      "starts every %s today when there is no other date", (word, recurrence) => {
        expect(parseQuickAdd(`Run every ${word}`, now)).toMatchObject({
          title: "Run", recurrence, dueAt: new Date(2026, 11, 2), dueHasTime: false,
        });
      },
    );

    it("keeps a supplied first date and time for repeats", () => {
      expect(parseQuickAdd("Run every day tomorrow at 6am", now)).toMatchObject({
        title: "Run", recurrence: "daily", dueAt: new Date(2026, 11, 3, 6), dueHasTime: true,
      });
    });
  });

  it("parses the example from the brief", () => {
    const r = parseQuickAdd("Pay rent tomorrow 5pm !high", now);
    expect(r.title).toBe("Pay rent");
    expect(r.priority).toBe("high");
    expect(r.dueHasTime).toBe(true);
    expect(r.dueAt).not.toBeNull();
    expect(r.dueAt!.getFullYear()).toBe(2026);
    expect(r.dueAt!.getMonth()).toBe(11);
    expect(r.dueAt!.getDate()).toBe(3);
    expect(r.dueAt!.getHours()).toBe(17);
    expect(r.dueAt!.getMinutes()).toBe(0);
  });

  it("returns no date, time or priority for plain text", () => {
    const r = parseQuickAdd("Buy oat milk", now);
    expect(r).toMatchObject({ title: "Buy oat milk", dueAt: null, dueHasTime: false, priority: null });
  });

  it("handles date-only input at local midnight", () => {
    const r = parseQuickAdd("File taxes Dec 15", now);
    expect(r.title).toBe("File taxes");
    expect(r.dueHasTime).toBe(false);
    expect(r.dueAt).toEqual(new Date(2026, 11, 15));
  });

  it("treats 'today' as today and understands 'in 3 days'", () => {
    expect(parseQuickAdd("Call mum today", now).dueAt).toEqual(new Date(2026, 11, 2));
    expect(parseQuickAdd("Review in 3 days", now).dueAt).toEqual(new Date(2026, 11, 5));
  });

  it("chooses the next weekday, never today", () => {
    // Wednesday -> next Friday is Dec 4.
    expect(parseQuickAdd("Gym friday 18:30", now).dueAt).toEqual(new Date(2026, 11, 4, 18, 30));
    // "wed" on a Wednesday means next week.
    expect(parseQuickAdd("Standup wed", now).dueAt).toEqual(new Date(2026, 11, 9));
  });

  it("parses 12-hour times with am/pm and noon", () => {
    expect(parseQuickAdd("Standup tomorrow 9:30am", now).dueAt).toEqual(new Date(2026, 11, 3, 9, 30));
    expect(parseQuickAdd("Lunch tomorrow at 12pm", now).dueAt).toEqual(new Date(2026, 11, 3, 12, 0));
    expect(parseQuickAdd("Lunch tomorrow at 12am", now).dueAt).toEqual(new Date(2026, 11, 3, 0, 0));
    expect(parseQuickAdd("Lunch tomorrow noon", now).dueAt).toEqual(new Date(2026, 11, 3, 12, 0));
  });

  it("extracts tags, a project and priority shorthand", () => {
    const r = parseQuickAdd("Renew passport #Admin #urgent @home !h", now);
    expect(r.title).toBe("Renew passport");
    expect(r.tags).toEqual(["admin", "urgent"]);
    expect(r.projectName).toBe("home");
    expect(r.priority).toBe("high");
  });

  it("detects recurrence", () => {
    expect(parseQuickAdd("Water plants every week", now).recurrence).toBe("weekly");
    expect(parseQuickAdd("Pay rent every month", now).recurrence).toBe("monthly");
    const r = parseQuickAdd("Team sync every monday 10am", now);
    expect(r.recurrence).toBe("weekly");
    expect(r.dueAt).toEqual(new Date(2026, 11, 7, 10, 0));
  });

  it("falls back to the raw input when nothing is left as a title", () => {
    expect(parseQuickAdd("!high", now).title).toBe("!high");
  });
});
