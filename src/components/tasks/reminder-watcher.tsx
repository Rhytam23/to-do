"use client";

import { useEffect } from "react";
import { api } from "@/lib/http";
import { createToastNotifier, type Notifier } from "@/features/reminders/notifier";
import { useToast } from "@/components/ui/toast";
import type { Task } from "@/types/task";

const POLL_MS = 60_000;

/**
 * Polls the server for reminders that are due. The delivery method lives behind the
 * Notifier interface, so push or email can replace the toast without touching this file.
 */
export function ReminderWatcher({ notifier }: { notifier?: Notifier }) {
  const toast = useToast();

  useEffect(() => {
    const active: Notifier = notifier ?? createToastNotifier((m) => toast.show(m));
    let stopped = false;

    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await api<{ tasks: Task[] }>("/api/reminders/due", { method: "POST" });
        if (stopped) return;
        for (const t of res.tasks) {
          active.notify({ taskId: t.id, title: t.title, dueAt: t.dueAt });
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
  }, [notifier, toast]);

  return null;
}
