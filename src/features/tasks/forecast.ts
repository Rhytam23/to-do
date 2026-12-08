/**
 * Finish-time forecast from a user's own history. Pure: no database, no clock. The caller passes
 * the records and the "as of" moment, and only records completed by that moment are used.
 *
 * Lag = calendar days from when a task was added to when it was completed.
 * Lateness = calendar days the completion falls after the due date (negative = early).
 */

export const MIN_RECORDS_FOR_OWN_HISTORY = 10;

export interface ForecastRecord {
  typeKey: string;
  addedAt: Date;
  dueAt: Date | null;
  completedAt: Date | null;
}

export interface TypeStats {
  typeKey: string;
  /** Completed records used for this type. */
  count: number;
  /** Days from entry to completion at the 50th and 80th percentile. */
  p50Days: number;
  p80Days: number;
  /** Share of completions after the due date, between 0 and 1. Null when no record has a due date. */
  lateShare: number | null;
  /** True when this type has enough of its own history. Otherwise the numbers come from all types. */
  ownHistory: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar-day difference in local time, so a 23:30 completion on the due day is not "late". */
export function calendarDaysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / DAY_MS);
}

/** Nearest-rank percentile of a sorted, non-empty array. */
export function percentile(sorted: number[], q: number): number {
  const rank = Math.ceil(q * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))];
}

interface Sample {
  lag: number;
  late: boolean | null;
}

function samplesFor(records: ForecastRecord[], asOf: Date): Sample[] {
  const out: Sample[] = [];
  for (const r of records) {
    if (!r.completedAt || r.completedAt > asOf || r.addedAt > asOf) continue;
    const lag = calendarDaysBetween(r.addedAt, r.completedAt);
    if (lag < 0) continue;
    const late = r.dueAt ? calendarDaysBetween(r.dueAt, r.completedAt) > 0 : null;
    out.push({ lag, late });
  }
  return out;
}

function statsFrom(typeKey: string, samples: Sample[], ownHistory: boolean): TypeStats {
  const lags = samples.map((s) => s.lag).sort((x, y) => x - y);
  const dated = samples.filter((s) => s.late !== null);
  return {
    typeKey,
    count: samples.length,
    p50Days: percentile(lags, 0.5),
    p80Days: percentile(lags, 0.8),
    lateShare: dated.length ? dated.filter((s) => s.late).length / dated.length : null,
    ownHistory,
  };
}

/** Stats for every task type, plus one pooled entry under the key "*" used as the fallback. */
export function buildForecasts(records: ForecastRecord[], asOf: Date): Map<string, TypeStats> {
  const samples = samplesFor(records, asOf);
  const byType = new Map<string, Sample[]>();
  for (const r of records) {
    const list = byType.get(r.typeKey) ?? [];
    list.push(...samplesFor([r], asOf));
    byType.set(r.typeKey, list);
  }

  const result = new Map<string, TypeStats>();
  result.set("*", statsFrom("*", samples, false));
  for (const [typeKey, list] of byType) {
    result.set(typeKey, statsFrom(typeKey, list, list.length >= MIN_RECORDS_FOR_OWN_HISTORY));
  }
  return result;
}

/** Forecast for one task type: its own history when it has enough, otherwise the pooled history. */
export function forecastFor(typeKey: string, forecasts: Map<string, TypeStats>): TypeStats | null {
  const own = forecasts.get(typeKey);
  if (own && own.ownHistory) return own;
  const pooled = forecasts.get("*");
  if (!pooled || pooled.count === 0) return null;
  return { ...pooled, typeKey, ownHistory: false };
}

/**
 * A deadline gap (days from entry to due date) that would cover 80% of past completions.
 * Returns null when the type has no own history, because a suggestion would not be based on the user.
 */
export function suggestedDeadlineGap(stats: TypeStats, currentGapDays: number): number | null {
  if (!stats.ownHistory) return null;
  if (stats.p80Days <= currentGapDays) return null;
  return stats.p80Days;
}
