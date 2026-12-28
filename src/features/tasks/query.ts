import type { Priority, Task, TaskQuery, TaskSort, ViewKey } from "@/types/task";
import { endOfDay, startOfDay, viewToQuery } from "./views";

/** On-screen filters. They combine with the sidebar view in buildQuery. */
export interface Filters {
  q: string;
  priority: Priority | "";
  tag: string;
  categoryId: string;
  due: "any" | "overdue" | "today" | "next7" | "none";
  sort: TaskSort | "";
}

export const EMPTY_FILTERS: Filters = { q: "", priority: "", tag: "", categoryId: "", due: "any", sort: "" };

/** Applies the sidebar view and the on-screen filters to one base query. */
export function buildQuery(view: ViewKey, f: Filters, now: Date): TaskQuery {
  const q: TaskQuery = { ...viewToQuery(view, now) };
  if (f.q.trim()) q.q = f.q.trim();
  if (f.priority) q.priority = f.priority;
  if (f.tag) q.tag = f.tag;
  if (f.categoryId) q.categoryId = f.categoryId;
  if (f.sort) q.sort = f.sort;
  if (f.due !== "any") {
    delete q.dueFrom;
    delete q.dueTo;
    delete q.noDue;
    if (f.due === "overdue") {
      q.status = "open";
      q.overdueNow = now.toISOString();
      q.overdueDayStart = startOfDay(now).toISOString();
    }
    if (f.due === "today") {
      q.dueFrom = startOfDay(now).toISOString();
      q.dueTo = endOfDay(now).toISOString();
    }
    if (f.due === "next7") {
      q.dueFrom = startOfDay(now).toISOString();
      q.dueTo = endOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)).toISOString();
    }
    if (f.due === "none") q.noDue = true;
  }
  return q;
}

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
