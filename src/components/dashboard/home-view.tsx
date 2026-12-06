"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/http";
import { clientTimeQuery } from "@/features/tasks/client-time";
import type { HomeSummary } from "@/types/dashboard";
import type { Task } from "@/types/task";
import { DashboardTaskSection } from "./dashboard-task-section";
import { EditorProvider } from "@/components/tasks/editor-context";

/** Signed-in landing page: Today, Needs attention, Upcoming and Recently completed. */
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
