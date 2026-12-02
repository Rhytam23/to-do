import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "@/features/quick-add/parse";

// Wednesday 2026-12-02 10:00 local time.
const now = new Date(2026, 11, 2, 10, 0, 0);

describe("parseQuickAdd", () => {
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
