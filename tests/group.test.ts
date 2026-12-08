import { describe, expect, it } from "vitest";
import { groupTodayTasks, groupUpcomingTasks, localDayKey } from "@/features/tasks/group";
import type { Task } from "@/types/task";

// Local-time constructors so the tests pass in any timezone.
const NOW = new Date(2026, 11, 6, 10, 30); // Sun 6 Dec 2026, 10:30 local

function task(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    projectId: null,
    parentId: null,
    title: id,
    notes: "",
    dueAt: null,
    dueHasTime: false,
    startAt: null,
    priority: "medium",
    completed: false,
    completedAt: null,
    completionLabel: null,
    progress: 0,
    archived: false,
    category: null,
    teamId: null,
    assigneeId: null,
    position: 0,
    recurrence: null,
    reminderAt: null,
    tags: [],
    checklist: [],
    subtasks: [],
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

const ids = (tasks: Task[]) => tasks.map((t) => t.id);

describe("groupTodayTasks", () => {
  it("puts timed tasks whose time has passed under Overdue and later ones under Today", () => {
    const groups = groupTodayTasks(
      [
        task("late-timed", { dueAt: new Date(2026, 11, 6, 9, 0).toISOString(), dueHasTime: true }),
        task("later-timed", { dueAt: new Date(2026, 11, 6, 18, 0).toISOString(), dueHasTime: true }),
      ],
      NOW,
    );
    expect(groups.map((g) => g.title)).toEqual(["Overdue", "Today"]);
    expect(ids(groups[0].tasks)).toEqual(["late-timed"]);
    expect(ids(groups[1].tasks)).toEqual(["later-timed"]);
  });

  it("keeps a date-only task due today under Today", () => {
    const groups = groupTodayTasks(
      [task("today-date", { dueAt: new Date(2026, 11, 6).toISOString(), dueHasTime: false })],
      NOW,
    );
    expect(groups.map((g) => g.title)).toEqual(["Today"]);
  });

  it("treats a date-only task from yesterday as overdue", () => {
    const groups = groupTodayTasks(
      [task("yesterday", { dueAt: new Date(2026, 11, 5).toISOString(), dueHasTime: false })],
      NOW,
    );
    expect(groups.map((g) => g.title)).toEqual(["Overdue"]);
  });

  it("never marks completed tasks overdue", () => {
    const groups = groupTodayTasks(
      [
        task("done-late", {
          dueAt: new Date(2026, 11, 5).toISOString(),
          completed: true,
          completedAt: new Date(2026, 11, 6, 8).toISOString(),
        }),
      ],
      NOW,
    );
    expect(groups.map((g) => g.title)).toEqual(["Today"]);
  });

  it("puts tasks due after today and undated tasks under Later", () => {
    const groups = groupTodayTasks(
      [
        task("in-three-days", { dueAt: new Date(2026, 11, 9).toISOString() }),
        task("undated"),
        task("due-today", { dueAt: new Date(2026, 11, 6, 20).toISOString(), dueHasTime: true }),
      ],
      NOW,
    );
    expect(groups.map((g) => g.title)).toEqual(["Today", "Later"]);
    expect(ids(groups[1].tasks)).toEqual(["in-three-days", "undated"]);
  });

  it("omits empty groups", () => {
    expect(groupTodayTasks([], NOW)).toEqual([]);
    const groups = groupTodayTasks([task("only-today", { dueAt: new Date(2026, 11, 6).toISOString() })], NOW);
    expect(groups.map((g) => g.key)).toEqual(["today"]);
  });
});

describe("groupUpcomingTasks", () => {
  it("titles the next local day Tomorrow and groups tasks by local day", () => {
    const tomorrow = new Date(2026, 11, 7, 9, 0).toISOString();
    const dayAfter = new Date(2026, 11, 8, 12, 0).toISOString();
    const groups = groupUpcomingTasks(
      [
        task("a", { dueAt: tomorrow, dueHasTime: true }),
        task("b", { dueAt: tomorrow, dueHasTime: true }),
        task("c", { dueAt: dayAfter, dueHasTime: true }),
      ],
      NOW,
      "en-US",
    );
    expect(groups.map((g) => g.title)[0]).toBe("Tomorrow");
    expect(ids(groups[0].tasks)).toEqual(["a", "b"]);
    expect(groups).toHaveLength(2);
    expect(groups[1].title).not.toBe("Tomorrow");
    expect(groups[1].title).toMatch(/Tuesday/);
    expect(groups[1].title).toMatch(/December/);
    expect(ids(groups[1].tasks)).toEqual(["c"]);
  });

  it("uses one group per day even when the input is not in day order", () => {
    const groups = groupUpcomingTasks(
      [
        task("later", { dueAt: new Date(2026, 11, 9).toISOString() }),
        task("tomorrow", { dueAt: new Date(2026, 11, 7).toISOString() }),
        task("later2", { dueAt: new Date(2026, 11, 9, 15).toISOString(), dueHasTime: true }),
      ],
      NOW,
      "en-US",
    );
    expect(groups.map((g) => g.key)).toEqual([
      localDayKey(new Date(2026, 11, 9)),
      localDayKey(new Date(2026, 11, 7)),
    ]);
    expect(ids(groups[0].tasks)).toEqual(["later", "later2"]);
  });

  it("puts undated tasks last under No date", () => {
    const groups = groupUpcomingTasks(
      [task("none"), task("tomorrow", { dueAt: new Date(2026, 11, 7).toISOString() })],
      NOW,
      "en-US",
    );
    expect(groups.map((g) => g.title)).toEqual(["Tomorrow", "No date"]);
  });
});

describe("localDayKey", () => {
  it("uses the local calendar day, zero-padded", () => {
    expect(localDayKey(new Date(2026, 0, 3, 23, 59))).toBe("2026-01-03");
  });
});
