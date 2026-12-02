export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const RECURRENCES = ["daily", "weekly", "monthly", "yearly"] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

export interface SubtaskSummary {
  id: string;
  title: string;
  completed: boolean;
}

/** Task as returned by the API. Dates are ISO strings. */
export interface Task {
  id: string;
  projectId: string | null;
  parentId: string | null;
  title: string;
  notes: string;
  dueAt: string | null;
  dueHasTime: boolean;
  priority: Priority;
  completed: boolean;
  completedAt: string | null;
  position: number;
  recurrence: Recurrence | null;
  reminderAt: string | null;
  tags: string[];
  checklist: ChecklistItem[];
  subtasks: SubtaskSummary[];
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus = "open" | "completed";
export type TaskSort = "manual" | "due" | "priority" | "created" | "title";

/** Query for GET /api/tasks. Filtering happens in the service, sorting in features/tasks/query.ts. */
export interface TaskQuery {
  status?: TaskStatus;
  /** A project id, or "none" for the Inbox. */
  projectId?: string;
  q?: string;
  priority?: Priority;
  tag?: string;
  /** Only tasks due on or after this instant. */
  dueFrom?: string;
  /** Only tasks due on or before this instant (overdue tasks are included). */
  dueTo?: string;
  /** Only tasks with no due date. */
  noDue?: boolean;
  sort?: TaskSort;
}

/** Named views in the sidebar. They map to TaskQuery values in the client. */
export type ViewKey = "today" | "upcoming" | "all" | "completed" | "inbox" | `project:${string}`;
