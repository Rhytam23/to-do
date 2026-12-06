import type { TaskQuery, ViewKey } from "@/types/task";

export const VIEW_TITLES = {
  today: "Today",
  upcoming: "Upcoming",
  all: "All tasks",
  completed: "Completed",
  inbox: "Inbox",
  archived: "Archived",
} as const;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

/**
 * Maps a sidebar view to a query. Dates are computed on the client so "today" follows
 * the user's own timezone. The server never guesses the timezone.
 */
export function viewToQuery(view: ViewKey, now: Date = new Date()): TaskQuery {
  if (view.startsWith("project:")) {
    return { status: "open", projectId: view.slice("project:".length), sort: "manual" };
  }
  switch (view) {
    case "today":
      return { status: "open", dueTo: endOfDay(now).toISOString(), sort: "due" };
    case "upcoming": {
      const tomorrow = startOfDay(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return { status: "open", dueFrom: tomorrow.toISOString(), sort: "due" };
    }
    case "all":
      return { status: "open", sort: "manual" };
    case "completed":
      return { status: "completed", sort: "created" };
    case "inbox":
      return { status: "open", projectId: "none", sort: "manual" };
    case "archived":
      return { archived: true, sort: "created" };
  }
  return { status: "open", sort: "manual" };
}
