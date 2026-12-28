import type { Task } from "./task";

export interface DashboardSection {
  /** Total matching tasks, even when `tasks` is cut to the section limit. */
  total: number;
  tasks: Task[];
}

export interface DoFirstSection extends DashboardSection {
  /** Short reason per task id, for the tasks listed in this section. */
  reasons: Record<string, string>;
}

export interface HomeSummary {
  doFirst: DoFirstSection;
  today: DashboardSection;
  needsAttention: DashboardSection;
  upcoming: DashboardSection;
  weeklyTotal: number;
  recentlyCompleted: DashboardSection;
}
