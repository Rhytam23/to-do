import type { Priority, Task, TaskSort } from "@/types/task";

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

function dueTime(t: Task): number {
  return t.dueAt ? Date.parse(t.dueAt) : Number.POSITIVE_INFINITY;
}

/**
 * Sorts tasks in memory. Pure, so it can be unit-tested and reused by any view.
 * Ties fall back to manual position, then creation time, so the order is stable.
 */
export function sortTasks(tasks: Task[], sort: TaskSort = "manual"): Task[] {
  const byManual = (a: Task, b: Task) =>
    a.position - b.position || Date.parse(a.createdAt) - Date.parse(b.createdAt);

  const copy = [...tasks];
  switch (sort) {
    case "manual":
      return copy.sort(byManual);
    case "due":
      return copy.sort((a, b) => dueTime(a) - dueTime(b) || byManual(a, b));
    case "priority":
      return copy.sort(
        (a, b) =>
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
          dueTime(a) - dueTime(b) ||
          byManual(a, b),
      );
    case "created":
      return copy.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    case "title":
      return copy.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
  }
}

/** Tasks whose title or notes contain the query (case-insensitive). Used for optimistic local filtering. */
export function matchesSearch(task: Pick<Task, "title" | "notes">, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return task.title.toLowerCase().includes(needle) || task.notes.toLowerCase().includes(needle);
}
