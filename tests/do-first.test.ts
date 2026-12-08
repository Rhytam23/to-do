import { describe, expect, it } from "vitest";
import {
  lateHistoryByType,
  latenessForTitle,
  rankDoFirst,
  type CompletedTaskLike,
  type RankableTask,
} from "@/features/tasks/do-first";

// Local-time fixtures so the tests hold in any timezone. "Today" is 8 Dec 2026.
const NOW = new Date(2026, 11, 8, 10, 0);
const DAY_START = new Date(2026, 11, 8);

const dateOnly = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const timed = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min);

function task(overrides: Partial<RankableTask> = {}): RankableTask {
  return {
    id: "task",
    title: "Task",
    dueAt: null,
    dueHasTime: false,
    priority: "medium",
    ...overrides,
  };
}

describe("rankDoFirst", () => {
  it("puts overdue tasks first, then fewer days left, and undated tasks last", () => {
    const ranked = rankDoFirst(
      [
        task({ id: "later", dueAt: dateOnly(2026, 12, 20) }),
        task({ id: "none" }),
        task({ id: "overdue", dueAt: dateOnly(2026, 12, 7) }),
        task({ id: "soon", dueAt: dateOnly(2026, 12, 9) }),
      ],
      NOW,
      DAY_START,
    );

    expect(ranked.map((r) => r.task.id)).toEqual(["overdue", "soon", "later", "none"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(ranked[0].reason).toBe("Overdue by 1 day");
    expect(ranked[1].reason).toBe("Due tomorrow");
    expect(ranked[2].reason).toBe("Due in 12 days");
    expect(ranked[3].reason).toBe("No deadline");
  });

  it("treats a timed task whose time has passed today as overdue", () => {
    const [ranked] = rankDoFirst([task({ dueAt: timed(2026, 12, 8, 9), dueHasTime: true })], NOW, DAY_START);
    expect(ranked.overdue).toBe(true);
    expect(ranked.daysLeft).toBe(0);
    expect(ranked.reason).toBe("Overdue");
  });

  it("keeps the explicit priority: high ranks before low on the same day", () => {
    const ranked = rankDoFirst(
      [
        task({ id: "low", title: "Low", dueAt: dateOnly(2026, 12, 9), priority: "low" }),
        task({ id: "high", title: "High", dueAt: dateOnly(2026, 12, 9), priority: "high" }),
      ],
      NOW,
      DAY_START,
    );

    expect(ranked.map((r) => r.task.id)).toEqual(["high", "low"]);
    expect(ranked[0].task.priority).toBe("high");
    expect(ranked[0].reason).toBe("Due tomorrow; high priority");
  });

  it("uses lateness history after priority and gives a short reason", () => {
    const ranked = rankDoFirst(
      [
        task({ id: "on-time", dueAt: dateOnly(2026, 12, 10), lateness: { completed: 4, late: 1 } }),
        task({ id: "late", dueAt: dateOnly(2026, 12, 10), lateness: { completed: 4, late: 3 } }),
        task({ id: "new", dueAt: dateOnly(2026, 12, 10) }),
      ],
      NOW,
      DAY_START,
    );

    expect(ranked.map((r) => r.task.id)).toEqual(["late", "on-time", "new"]);
    expect(ranked[0].reason).toBe("Due in 2 days; usually late");
    expect(ranked[1].reason).toBe("Due in 2 days; sometimes late");
    expect(ranked[2].reason).toBe("Due in 2 days");
  });

  it("does not count a task type with no history as late", () => {
    const [ranked] = rankDoFirst([task({ dueAt: dateOnly(2026, 12, 10) })], NOW, DAY_START);
    expect(ranked.lateRate).toBeNull();
    expect(ranked.reason).toBe("Due in 2 days");
  });

  it("breaks ties by the earlier deadline, then the title", () => {
    const deadlines = rankDoFirst(
      [
        task({ id: "afternoon", title: "Alpha", dueAt: timed(2026, 12, 10, 17), dueHasTime: true }),
        task({ id: "morning", title: "Zeta", dueAt: timed(2026, 12, 10, 9), dueHasTime: true }),
      ],
      NOW,
      DAY_START,
    );
    expect(deadlines.map((r) => r.task.id)).toEqual(["morning", "afternoon"]);

    const titles = rankDoFirst(
      [
        task({ id: "beta", title: "Beta", dueAt: dateOnly(2026, 12, 10) }),
        task({ id: "alpha", title: "Alpha", dueAt: dateOnly(2026, 12, 10) }),
      ],
      NOW,
      DAY_START,
    );
    expect(titles.map((r) => r.task.id)).toEqual(["alpha", "beta"]);
  });

  it("leaves completed tasks out of the order", () => {
    const ranked = rankDoFirst(
      [
        task({ id: "done", dueAt: dateOnly(2026, 12, 7), completedAt: dateOnly(2026, 12, 7) }),
        task({ id: "open", dueAt: dateOnly(2026, 12, 9) }),
      ],
      NOW,
      DAY_START,
    );
    expect(ranked.map((r) => r.task.id)).toEqual(["open"]);
    expect(ranked[0].rank).toBe(1);
  });

  it("is a pure function: the same inputs give the same order", () => {
    const tasks = [
      task({ id: "b", title: "Beta", dueAt: dateOnly(2026, 12, 10), priority: "high" }),
      task({ id: "a", title: "Alpha", dueAt: dateOnly(2026, 12, 10), priority: "high" }),
    ];
    expect(rankDoFirst(tasks, NOW, DAY_START)).toEqual(rankDoFirst(tasks, NOW, DAY_START));
  });
});

describe("lateHistoryByType", () => {
  const completed = (overrides: Partial<CompletedTaskLike> = {}): CompletedTaskLike => ({
    title: "Pay rent",
    dueAt: dateOnly(2026, 12, 1),
    dueHasTime: false,
    completedAt: dateOnly(2026, 12, 2),
    ...overrides,
  });

  it("counts only finished tasks with a due date", () => {
    const history = lateHistoryByType([
      completed(),
      completed({ title: "  PAY RENT ", dueAt: dateOnly(2026, 12, 5), completedAt: dateOnly(2026, 12, 4) }),
      completed({ dueAt: null }),
      completed({ completedAt: null }),
    ]);

    expect(history.get("pay rent")).toEqual({ completed: 2, late: 1 });
  });

  it("finds history for a title with different casing and spaces", () => {
    const history = lateHistoryByType([completed()]);
    expect(latenessForTitle("  pay RENT  ", history)).toEqual({ completed: 1, late: 1 });
    expect(latenessForTitle("Water plants", history)).toBeNull();
  });

  it("leaves out a task completed on its due day", () => {
    const history = lateHistoryByType([
      completed({ dueAt: dateOnly(2026, 12, 5), completedAt: timed(2026, 12, 5, 18) }),
    ]);
    expect(history.get("pay rent")).toEqual({ completed: 1, late: 0 });
  });
});
