"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/http";
import { clientTimeQuery } from "@/features/tasks/client-time";
import type { HomeSummary } from "@/types/dashboard";
import type { Task } from "@/types/task";
import { DashboardTaskSection } from "./dashboard-task-section";
import { EditorProvider } from "@/components/tasks/editor-context";

/**
 * One cell of the summary row. The whole cell is a link to its list, so the count is also the way in.
 * Numbers use the display face; the tone colours only the number, never the label.
 */
function SummaryStat({
  label,
  value,
  href,
  tone,
}: {
  label: string;
  value: number;
  href: string;
  tone?: "accent" | "danger";
}) {
  const toneClass = tone === "danger" ? "text-danger" : tone === "accent" ? "text-accent" : "text-ink";
  return (
    <div className="bg-surface">
      <Link href={href} className="block px-4 py-4 transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className={`mt-1 font-display text-3xl tabular-nums ${toneClass}`}>{value}</dd>
      </Link>
    </div>
  );
}

/** Signed-in landing page: a summary row, then Today, Needs attention, Upcoming and Recently completed. */
export function HomeView() {
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return api<HomeSummary>(`/api/dashboard/home${clientTimeQuery()}`)
      .then((data) => {
        setSummary(data);
        setError(null);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    let active = true;
    api<HomeSummary>(`/api/dashboard/home${clientTimeQuery()}`)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function toggle(task: Task) {
    await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { completed: !task.completed } });
    void load();
  }

  return (
    <EditorProvider>
      <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
        <h1 className="mb-8 font-display text-3xl text-ink">Home</h1>
        {error && <p role="alert" className="mb-6 text-sm text-danger">{error}</p>}
        {!summary && !error && <p className="text-sm text-muted">Loading your day…</p>}
        {summary && (
          <>
            <dl className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-rule bg-rule sm:grid-cols-4">
              <SummaryStat label="Today" value={summary.today.total} href="/today" tone="accent" />
              <SummaryStat label="Needs attention" value={summary.needsAttention.total} href="/needs-attention" tone="danger" />
              <SummaryStat label="Upcoming" value={summary.upcoming.total} href="/upcoming" />
              <SummaryStat label="Done this week" value={summary.recentlyCompleted.total} href="/completed" />
            </dl>
            <DashboardTaskSection
              title="Do first"
              total={summary.doFirst.total}
              tasks={summary.doFirst.tasks}
              reasons={summary.doFirst.reasons}
              viewAllHref="/all"
              emptyText="No open tasks."
              onToggle={toggle}
            />
            <DashboardTaskSection
              title="Today"
              total={summary.today.total}
              tasks={summary.today.tasks}
              viewAllHref="/today"
              emptyText="Nothing due today."
              onToggle={toggle}
            />
            <DashboardTaskSection
              title="Needs attention"
              total={summary.needsAttention.total}
              tasks={summary.needsAttention.tasks}
              viewAllHref="/needs-attention"
              emptyText="Nothing is overdue."
              onToggle={toggle}
            />
            <DashboardTaskSection
              title="Upcoming"
              total={summary.upcoming.total}
              tasks={summary.upcoming.tasks}
              viewAllHref="/upcoming"
              emptyText="Nothing scheduled after today."
              onToggle={toggle}
            />
            <DashboardTaskSection
              title="Recently completed"
              total={summary.recentlyCompleted.total}
              tasks={summary.recentlyCompleted.tasks}
              viewAllHref="/completed"
              emptyText=""
              hideWhenEmpty
              onToggle={toggle}
            />
          </>
        )}
      </div>
    </EditorProvider>
  );
}
