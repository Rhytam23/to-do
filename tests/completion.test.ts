import { describe, expect, it } from "vitest";
import {
  clampProgress,
  completionLabel,
  isOverdue,
  resolveCompletion,
} from "@/features/tasks/completion";

const NOW = new Date(2026, 5, 10, 15, 0); // 10 June 2026, 15:00 local
const DAY_START = new Date(2026, 5, 10); // 00:00 local

describe("clampProgress", () => {
  it("keeps values in 0 to 100 and rounds", () => {
    expect(clampProgress(-5)).toBe(0);
    expect(clampProgress(140)).toBe(100);
    expect(clampProgress(49.6)).toBe(50);
    expect(clampProgress(Number.NaN)).toBe(0);
  });
});

describe("resolveCompletion", () => {
  it("completing sets progress to 100 and stamps completedAt", () => {
    const r = resolveCompletion({ progress: 40, completedAt: null }, { completed: true }, NOW);
    expect(r).toEqual({ progress: 100, completedAt: NOW, completes: true });
  });

  it("progress 100 completes the task", () => {
    const r = resolveCompletion({ progress: 60, completedAt: null }, { progress: 100 }, NOW);
    expect(r.progress).toBe(100);
    expect(r.completedAt).toEqual(NOW);
    expect(r.completes).toBe(true);
  });

  it("a task that is already completed keeps its original completion time", () => {
    const earlier = new Date(2026, 5, 9, 9, 0);
    const r = resolveCompletion({ progress: 100, completedAt: earlier }, { completed: true }, NOW);
    expect(r.completedAt).toEqual(earlier);
    expect(r.completes).toBe(false);
  });

  it("reopening caps progress at 99", () => {
    const r = resolveCompletion({ progress: 100, completedAt: NOW }, { completed: false }, NOW);
    expect(r).toEqual({ progress: 99, completedAt: null, completes: false });
  });

  it("progress below 100 reopens a completed task", () => {
    const r = resolveCompletion({ progress: 100, completedAt: NOW }, { progress: 30 }, NOW);
    expect(r).toEqual({ progress: 30, completedAt: null, completes: false });
  });

  it("an unrelated update leaves completion alone", () => {
    const r = resolveCompletion({ progress: 20, completedAt: null }, {}, NOW);
    expect(r).toEqual({ progress: 20, completedAt: null, completes: false });
  });
});

describe("completionLabel", () => {
  it("is null for open tasks and tasks without a due date", () => {
    expect(completionLabel(null, NOW, true)).toBeNull();
    expect(completionLabel(NOW, null, false)).toBeNull();
  });

  it("timed task: on time when completed before the due time", () => {
    const due = new Date(2026, 5, 10, 17, 0);
    expect(completionLabel(new Date(2026, 5, 10, 16, 59), due, true)).toBe("on_time");
    expect(completionLabel(new Date(2026, 5, 10, 17, 1), due, true)).toBe("late");
  });

  it("date-only task: on time anytime that day, late the next day", () => {
    const due = new Date(2026, 5, 10); // stored at 00:00
    expect(completionLabel(new Date(2026, 5, 10, 23, 30), due, false)).toBe("on_time");
    expect(completionLabel(new Date(2026, 5, 11, 0, 30), due, false)).toBe("late");
  });
});

describe("isOverdue", () => {
  it("timed task becomes overdue as soon as its time passes", () => {
    const task = { dueAt: new Date(2026, 5, 10, 14, 0), dueHasTime: true, completedAt: null };
    expect(isOverdue(task, NOW, DAY_START)).toBe(true);
    expect(isOverdue({ ...task, dueAt: new Date(2026, 5, 10, 16, 0) }, NOW, DAY_START)).toBe(false);
  });

  it("date-only task due today is not overdue during the day", () => {
    const task = { dueAt: new Date(2026, 5, 10), dueHasTime: false, completedAt: null };
    expect(isOverdue(task, NOW, DAY_START)).toBe(false);
  });

  it("date-only task becomes overdue from the start of the next local day", () => {
    const task = { dueAt: new Date(2026, 5, 10), dueHasTime: false, completedAt: null };
    const nextDay = new Date(2026, 5, 11, 0, 0);
    expect(isOverdue(task, nextDay, nextDay)).toBe(true);
  });

  it("completed or undated tasks are never overdue", () => {
    expect(isOverdue({ dueAt: null, dueHasTime: false, completedAt: null }, NOW, DAY_START)).toBe(false);
    expect(
      isOverdue({ dueAt: new Date(2020, 0, 1), dueHasTime: true, completedAt: NOW }, NOW, DAY_START),
    ).toBe(false);
  });
});
