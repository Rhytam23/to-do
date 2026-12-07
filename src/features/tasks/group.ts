import type { Task } from "@/types/task";
import { isOverdue } from "./completion";
import { endOfDay, startOfDay } from "./views";

/** A heading and the tasks listed under it. Order of tasks inside a group is the input order. */
export interface TaskGroup {
  key: string;
  title: string;
  tasks: Task[];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for a Date in local time. Used as a stable key per local day. */
export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Today view: open tasks split into "Overdue", "Today" and "Later".
 * Overdue uses the same rule as isOverdue (timed tasks once their time passes, date-only tasks
 * from the next local day). Later covers tasks due after today and undated ones, which appear
 * when a due filter such as "Next 7 days" widens the list. Empty groups are left out.
 */
export function groupTodayTasks(tasks: Task[], now: Date): TaskGroup[] {
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now).getTime();
  const overdue: Task[] = [];
  const today: Task[] = [];
  const later: Task[] = [];

  for (const task of tasks) {
    const late = isOverdue(
      {
        dueAt: task.dueAt ? new Date(task.dueAt) : null,
        dueHasTime: task.dueHasTime,
        completedAt: task.completedAt ? new Date(task.completedAt) : null,
      },
      now,
      dayStart,
    );
    if (late) overdue.push(task);
    else if (task.dueAt && Date.parse(task.dueAt) <= dayEnd) today.push(task);
    else later.push(task);
  }

  return [
    { key: "overdue", title: "Overdue", tasks: overdue },
    { key: "today", title: "Today", tasks: today },
    { key: "later", title: "Later", tasks: later },
  ].filter((g) => g.tasks.length > 0);
}

/**
 * Upcoming view: one group per local day. The day after today is titled "Tomorrow", later days
 * with the weekday and date. Undated tasks, if any, go last under "No date".
 */
export function groupUpcomingTasks(tasks: Task[], now: Date, locale?: string): TaskGroup[] {
  const tomorrowKey = localDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const byDay = new Map<string, TaskGroup>();
  const undated: Task[] = [];

  for (const task of tasks) {
    if (!task.dueAt) {
      undated.push(task);
      continue;
    }
    const due = new Date(task.dueAt);
    const key = localDayKey(due);
    let group = byDay.get(key);
    if (!group) {
      group = {
        key,
        title: key === tomorrowKey ? "Tomorrow" : dayTitle(due, locale),
        tasks: [],
      };
      byDay.set(key, group);
    }
    group.tasks.push(task);
  }

  const groups = [...byDay.values()];
  if (undated.length > 0) groups.push({ key: "no-date", title: "No date", tasks: undated });
  return groups;
}

function dayTitle(d: Date, locale?: string): string {
  return d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}
