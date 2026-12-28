/** Local-time helpers. Storage is UTC ISO; the UI always shows the user's own timezone. */

export const pad = (n: number) => String(n).padStart(2, "0");

/** Local midnight of the day that contains `d`. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "YYYY-MM-DD" for an ISO instant, in local time. */
export function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "HH:mm" for an ISO instant, in local time. */
export function toTimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" for datetime-local inputs. */
export function toDateTimeInput(iso: string | null): string {
  if (!iso) return "";
  return `${toDateInput(iso)}T${toTimeInput(iso)}`;
}

/** Combines a date (and optional time) from form inputs into an ISO instant. */
export function fromLocalParts(date: string, time: string): { dueAt: string | null; dueHasTime: boolean } {
  if (!date) return { dueAt: null, dueHasTime: false };
  const hasTime = Boolean(time);
  const d = new Date(`${date}T${hasTime ? time : "00:00"}`);
  return { dueAt: Number.isNaN(d.getTime()) ? null : d.toISOString(), dueHasTime: hasTime };
}

export function fromDateTimeInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function startOfToday(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Friendly due label: "Today 5:00 PM", "Tomorrow", "Overdue, Dec 1", "Dec 5". */
export function formatDue(iso: string | null, hasTime: boolean, now = new Date()): { label: string; tone: "overdue" | "today" | "normal" } | null {
  if (!iso) return null;
  const due = new Date(iso);
  const today = startOfToday(now);
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round((dueDay.getTime() - today.getTime()) / 86_400_000);
  const time = hasTime ? due.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";

  if (diffDays < 0 || (hasTime && due < now)) {
    const day = due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return { label: `Overdue, ${day}${time ? ` ${time}` : ""}`, tone: "overdue" };
  }
  if (diffDays === 0) return { label: time ? `Today ${time}` : "Today", tone: "today" };
  if (diffDays === 1) return { label: time ? `Tomorrow ${time}` : "Tomorrow", tone: "normal" };
  const day = due.toLocaleDateString(undefined, { weekday: diffDays < 7 ? "short" : undefined, month: "short", day: "numeric" });
  return { label: time ? `${day} ${time}` : day, tone: "normal" };
}
