import type { Task } from "./task";

export interface DashboardSection {
  /** Total matching tasks, even when `tasks` is cut to the section limit. */
  total: number;
  tasks: Task[];
}

export interface HomeSummary {
  today: DashboardSection;
  needsAttention: DashboardSection;
  upcoming: DashboardSection;
  recentlyCompleted: DashboardSection;
}
