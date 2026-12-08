"use client";

import { useEffect, useState } from "react";
import { repeatMessage } from "@/features/tasks/repeat";
import { api } from "@/lib/http";
import { btnSecondary } from "@/components/ui/styles";

/** What the server returns for the hint. Dates are left out. */
export interface RepeatHint {
  count: number;
  lastDoneDaysAgo: number | null;
  priority: "low" | "medium" | "high";
  deadlineGapDays: number | null;
}

/**
 * The repeat hint for a title being typed in a new task (issue #58). Waits for a short pause
 * after typing, then asks the server. Returns null while nothing matches or when disabled.
 */
export function useRepeatHint(title: string, enabled: boolean): RepeatHint | null {
  const [hint, setHint] = useState<{ key: string; value: RepeatHint | null } | null>(null);
  const key = title.trim();

  useEffect(() => {
    if (!enabled || !key) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api<{ summary: RepeatHint | null }>(`/api/tasks/similar?title=${encodeURIComponent(key)}`);
        if (!cancelled) setHint({ key, value: res.summary });
      } catch {
        if (!cancelled) setHint({ key, value: null });
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key, enabled]);

  // A hint is shown only for the title it was fetched for, so an old answer never sticks around.
  return enabled && hint?.key === key ? hint.value : null;
}

interface PanelProps {
  hint: RepeatHint;
  /** Fills priority and due date from the past entries. Only runs when the user clicks. */
  onUse: () => void;
}

export function RepeatHintPanel({ hint, onUse }: PanelProps) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rule bg-paper px-3 py-2 text-sm dark:border-rule dark:bg-paper-2">
      <p className="text-ink dark:text-ink">{repeatMessage(hint)}</p>
      <button type="button" onClick={onUse} className={btnSecondary}>
        Use past priority{hint.deadlineGapDays !== null ? " and due date" : ""}
      </button>
    </div>
  );
}
