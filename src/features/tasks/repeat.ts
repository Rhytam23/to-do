/*
 * Repeated entries (issue #58). Pure rules: no database or React.
 *
 * When a new title matches an earlier task (case-insensitive, trimmed), the app tells the user
 * how often it was added, when it was last done, and the usual priority and deadline gap.
 * Nothing is created or filled in without the user choosing it.
 */

import type { Priority } from "@/types/task";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The comparison key for titles: trimmed and lower-cased. */
export function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

export interface PastEntry {
  title: string;
  createdAt: Date;
  completedAt: Date | null;
  priority: Priority;
  dueAt: Date | null;
}

export interface RepeatSummary {
  /** How many entries share this title, including open ones. */
  count: number;
  /** Most recent completion among the matches, or null when none was completed. */
  lastDoneAt: Date | null;
  /** Whole days between the last completion and now. Null when never done. */
  lastDoneDaysAgo: number | null;
  /** Most common priority among the matches. A tie goes to the most recently entered. */
  priority: Priority;
  /** Median days from entry to due date, over matches that had one. Null when none had a due date. */
  deadlineGapDays: number | null;
}

/** Summarises the earlier entries that match a title. Returns null when nothing matches. */
export function summarizeRepeats(title: string, entries: PastEntry[], now: Date): RepeatSummary | null {
  const key = normalizeTitle(title);
  if (!key) return null;
  const matches = entries
    .filter((e) => normalizeTitle(e.title) === key)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()); // newest first
  if (matches.length === 0) return null;

  let lastDoneAt: Date | null = null;
  for (const m of matches) {
    if (m.completedAt && (!lastDoneAt || m.completedAt.getTime() > lastDoneAt.getTime())) lastDoneAt = m.completedAt;
  }

  return {
    count: matches.length,
    lastDoneAt,
    lastDoneDaysAgo: lastDoneAt ? Math.max(0, Math.floor((now.getTime() - lastDoneAt.getTime()) / DAY_MS)) : null,
    priority: mostCommonPriority(matches),
    deadlineGapDays: medianDeadlineGap(matches),
  };
}

/** Most common priority; on a tie, the one used by the most recent match with that count wins. */
function mostCommonPriority(newestFirst: PastEntry[]): Priority {
  const counts = new Map<Priority, number>();
  for (const m of newestFirst) counts.set(m.priority, (counts.get(m.priority) ?? 0) + 1);
  let best: Priority = newestFirst[0].priority;
  let bestCount = 0;
  for (const m of newestFirst) {
    const c = counts.get(m.priority) ?? 0;
    if (c > bestCount) {
      best = m.priority;
      bestCount = c;
    }
  }
  return best;
}

/** Median whole days from entry to due date. Entries due before they were entered are ignored. */
function medianDeadlineGap(entries: PastEntry[]): number | null {
  const gaps = entries
    .filter((e) => e.dueAt && e.dueAt.getTime() >= e.createdAt.getTime())
    .map((e) => Math.round((e.dueAt!.getTime() - e.createdAt.getTime()) / DAY_MS))
    .sort((a, b) => a - b);
  if (gaps.length === 0) return null;
  const mid = Math.floor(gaps.length / 2);
  return gaps.length % 2 === 1 ? gaps[mid] : Math.round((gaps[mid - 1] + gaps[mid]) / 2);
}

/** The message shown to the user, e.g. "You've added this 3 times. Last done 12 days ago." */
export function repeatMessage(summary: Pick<RepeatSummary, "count" | "lastDoneDaysAgo">): string {
  const times = summary.count === 1 ? "time" : "times";
  const last =
    summary.lastDoneDaysAgo === null
      ? "Not done yet."
      : summary.lastDoneDaysAgo === 0
        ? "Last done today."
        : `Last done ${summary.lastDoneDaysAgo} ${summary.lastDoneDaysAgo === 1 ? "day" : "days"} ago.`;
  return `You've added this ${summary.count} ${times}. ${last}`;
}

/** The due day ("YYYY-MM-DD", local) for a gap in days from today. Null when there is no gap. */
export function dueDayForGap(gapDays: number | null, now: Date): string | null {
  if (gapDays === null) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + gapDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
