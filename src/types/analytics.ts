/** GET /api/analytics response. completedAt lists instants of tasks completed inside the range. */
export interface AnalyticsResponse {
  weeklyTarget: number | null;
  monthlyTarget: number | null;
  completedAt: string[];
}

export interface AnalyticsTargets {
  weeklyTarget: number | null;
  monthlyTarget: number | null;
}
