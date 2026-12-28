export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const RECURRENCES = ["daily", "weekly", "monthly", "yearly"] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskCategory {
  id: string;
  name: string;
  color: string;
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
  timeZone?: string | null;
  dueHasTime: boolean;
  priority: Priority;
  completed: boolean;
  completedAt: string | null;
  /** When work started. Set to the entry time when the user leaves it empty. */
  startAt: string | null;
  /** Derived from completedAt and the due date. Null while open or undated. */
  completionLabel: "on_time" | "late" | null;
  /** 0-100. 100 means completed. Reopening caps it at 99. */
  progress: number;
  archived: boolean;
  category: TaskCategory | null;
  /** Non-null for team tasks. Personal views never return them. */
  teamId: string | null;
  assigneeId: string | null;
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

/** Query for GET /api/tasks. Filtering happens in the service, sorting before pagination. */
export interface TaskQuery {
  page?: number;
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
  /** Overdue filtering uses the browser's current instant and local midnight together. */
  overdueNow?: string;
  overdueDayStart?: string;
  /** Only tasks with no due date. */
  noDue?: boolean;
  sort?: TaskSort;
  /** true = only archived tasks (Archived view). Other views never include archived tasks. */
  archived?: boolean;
  categoryId?: string;
}

/** Named views in the sidebar. They map to TaskQuery values in the client. */
export type ViewKey = "today" | "upcoming" | "all" | "completed" | "inbox" | "archived" | `project:${string}`;
