/** Calendar event as returned by the API. Instants are ISO strings (UTC). */
export interface CalendarEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  /** Linked task id, or null. */
  taskId: string | null;
  createdAt: string;
}

/** Lean task shape for the calendar. Only personal, top-level, non-archived, non-deleted tasks. */
export interface CalendarTask {
  id: string;
  title: string;
  dueAt: string | null;
  dueHasTime: boolean;
  completedAt: string | null;
}

/** GET /api/calendar response. Tasks are matched by dueAt inside the requested range. */
export interface CalendarResponse {
  events: CalendarEvent[];
  tasks: CalendarTask[];
}
