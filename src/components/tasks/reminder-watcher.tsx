"use client";

import { useEffect } from "react";
import { api } from "@/lib/http";
import type { Notifier, ReminderNotification } from "@/features/reminders/notifier";
import { useState } from "react";

const POLL_MS = 60_000;

/**
 * Polls the server for reminders that are due. The delivery method lives behind the
 * Notifier interface, so push or email can replace the toast without touching this file.
 */
export function ReminderWatcher({ notifier }: { notifier?: Notifier }) {
  const [pending, setPending] = useState<ReminderNotification[]>([]);
  useEffect(() => {
    let stopped = false;

    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const { lease, tasks } = await api<{
          lease: string; tasks: { id: string; title: string; dueAt: string | null }[];
        }>("/api/reminders/due", { method: "POST" });
        if (stopped || !tasks.length || document.hidden) return;
        const batch = tasks.map((t) => ({ taskId: t.id, title: t.title, dueAt: t.dueAt }));
        if (notifier) batch.forEach((item) => notifier.notify(item));
        else setPending((items) => [...items.filter((item) => !batch.some((t) => t.taskId === item.taskId)), ...batch]);
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (!stopped && !document.hidden) {
          await api("/api/reminders/due", { method: "PATCH", body: { lease, ids: tasks.map((t) => t.id) } });
        }
      } catch {
        /* offline or signed out: try again on the next tick */
      }
    }

    void check();
    const id = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [notifier]);

  if (!pending.length) return null;
  return (
    <aside role="status" aria-label="Task reminders" className="fixed bottom-4 right-4 z-50 max-h-64 max-w-xs overflow-auto rounded-md border border-rule bg-surface p-4 shadow-lg">
      <h2 className="font-semibold">Reminders ({pending.length})</h2>
      <ul>{pending.map((item) => <li key={item.taskId} className="my-2 break-words text-sm">{item.title}</li>)}</ul>
      <button className="text-sm text-accent" onClick={() => setPending([])}>Dismiss reminders</button>
    </aside>
  );
}
