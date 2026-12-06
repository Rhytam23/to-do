"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api, ApiError, toQueryString } from "@/lib/http";
import { useToast } from "@/components/ui/toast";
import { btnGhost, btnSecondary, cardClass } from "@/components/ui/styles";
import {
  addDays,
  addMonths,
  dayKey,
  groupByDay,
  monthGrid,
  monthGridRange,
  monthRange,
  weekDays,
  weekRange,
  type Range,
} from "@/features/calendar/buckets";
import { describePlanned, summarizePlanned } from "@/features/calendar/completion";
import type { CalendarEvent, CalendarResponse, CalendarTask } from "@/types/calendar";
import { EventForm } from "./event-form";

type Mode = "week" | "month";

const MONTH_CELL_LIMIT = 3;

// True only in the browser. Until hydration, nothing date-dependent renders, so the server's
// timezone and locale never decide the buckets.
const subscribeMounted = () => () => {};

function formatTime(iso: string, allDay: boolean): string {
  if (allDay) return "All day";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function formatRangeHeading(mode: Mode, anchor: Date, range: Range): string {
  if (mode === "month") return anchor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const last = addDays(range.start, 6);
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return `${fmt(range.start)} to ${fmt(last)}`;
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Something went wrong. Please try again.";
}

export function CalendarView() {
  const toast = useToast();
  const mounted = useSyncExternalStore(subscribeMounted, () => true, () => false);
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const range = useMemo(
    () => (mode === "week" ? weekRange(anchor) : monthGridRange(anchor)),
    [mode, anchor],
  );
  const fromIso = range.start.toISOString();
  const toIso = range.end.toISOString();

  useEffect(() => {
    const controller = new AbortController();
    api<CalendarResponse>(`/api/calendar${toQueryString({ from: fromIso, to: toIso })}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [fromIso, toIso, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Events that began before the visible range are filed under its first day, so they still show.
  const eventsByDay = useMemo(
    () =>
      groupByDay(data?.events ?? [], (e) => {
        const start = Date.parse(e.startsAt);
        return Number.isNaN(start) ? null : new Date(Math.max(start, range.start.getTime()));
      }),
    [data, range],
  );
  const tasksByDay = useMemo(() => groupByDay(data?.tasks ?? [], (t) => t.dueAt), [data]);
  const days = mode === "week" ? weekDays(range.start) : monthGrid(anchor);
  const todayKey = dayKey(new Date());

  const summaryText = useMemo(() => {
    if (!data) return "";
    if (mode === "week") return describePlanned(summarizePlanned(data.tasks, range), "this week");
    return describePlanned(summarizePlanned(data.tasks, monthRange(anchor)), "this month");
  }, [data, mode, range, anchor]);

  const step = (direction: 1 | -1) =>
    setAnchor((a) => (mode === "week" ? addDays(a, 7 * direction) : addMonths(a, direction)));

  const perform = async (work: () => Promise<unknown>, message: string) => {
    try {
      await work();
      toast.show(message);
      reload();
    } catch (err) {
      toast.show(errorMessage(err));
    }
  };

  const importEvent = (event: CalendarEvent) =>
    perform(() => api(`/api/calendar/events/${event.id}/import-task`, { method: "POST" }), "Event imported as a task");

  const deleteEvent = (event: CalendarEvent) =>
    perform(() => api(`/api/calendar/events/${event.id}`, { method: "DELETE" }), "Event deleted");

  const putOnCalendar = (task: CalendarTask) => {
    if (!task.dueAt) return Promise.resolve();
    return perform(
      () =>
        api(`/api/calendar/tasks/${task.id}/event`, {
          body: { title: task.title, startsAt: task.dueAt, allDay: !task.dueHasTime },
        }),
      "Task put on the calendar",
    );
  };

  if (!mounted) {
    return (
      <div className="settle mx-auto w-full max-w-6xl space-y-5">
        <h1 className="font-display text-4xl font-normal tracking-tight text-ink">Calendar</h1>
        <p className="text-sm text-muted">Loading</p>
      </div>
    );
  }

  return (
    <div className="settle mx-auto w-full max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-normal tracking-tight text-ink">Calendar</h1>
          <p className="mt-1 text-sm text-muted" aria-live="polite">
            {data ? summaryText : "Loading"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="View" className="inline-flex rounded-md border border-rule bg-surface p-0.5">
            {(["week", "month"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`rounded px-3 py-1.5 text-sm capitalize ${mode === m ? "bg-accent text-on-accent" : "text-muted hover:text-ink"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <button type="button" className={btnSecondary} onClick={() => step(-1)} aria-label={mode === "week" ? "Previous week" : "Previous month"}>
            Previous
          </button>
          <button type="button" className={btnGhost} onClick={() => setAnchor(new Date())}>
            Today
          </button>
          <button type="button" className={btnSecondary} onClick={() => step(1)} aria-label={mode === "week" ? "Next week" : "Next month"}>
            Next
          </button>
        </div>
      </header>

      <h2 className="text-lg font-medium text-ink">{formatRangeHeading(mode, anchor, range)}</h2>

      <EventForm defaultDate={anchor} tasks={data?.tasks ?? []} onCreated={reload} />

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {mode === "week" ? (
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((day) => {
            const key = dayKey(day);
            const dayEvents = eventsByDay.get(key) ?? [];
            const dayTasks = tasksByDay.get(key) ?? [];
            return (
              <section key={key} aria-label={day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} className={`${cardClass} flex min-h-40 flex-col p-3 ${key === todayKey ? "ring-1 ring-accent" : ""}`}>
                <header className="mb-2 flex items-baseline justify-between">
                  <span className="text-sm font-medium text-ink">{day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</span>
                  <DoneBadge tasks={dayTasks} day={day} />
                </header>
                <ul className="space-y-1.5">
                  {dayEvents.map((event) => (
                    <li key={event.id} className="rounded-md bg-paper-2 px-2 py-1.5 text-sm">
                      <div className="text-ink">
                        <span className="text-muted">{formatTime(event.startsAt, event.allDay)} </span>
                        {event.title}
                      </div>
                      <div className="mt-1 flex gap-2 text-xs">
                        {!event.taskId && (
                          <button type="button" className="text-accent underline-offset-2 hover:underline" onClick={() => importEvent(event)}>
                            Import as task
                          </button>
                        )}
                        {event.taskId && <span className="text-muted">Linked to a task</span>}
                        <button type="button" className="text-danger underline-offset-2 hover:underline" onClick={() => deleteEvent(event)}>
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                  {dayTasks.map((task) => (
                    <li key={task.id} className="flex items-start justify-between gap-2 rounded-md border border-rule px-2 py-1.5 text-sm">
                      <span className={task.completedAt ? "text-muted line-through" : "text-ink"}>{task.title}</span>
                      <button type="button" className="shrink-0 text-xs text-accent underline-offset-2 hover:underline" onClick={() => putOnCalendar(task)}>
                        Put on calendar
                      </button>
                    </li>
                  ))}
                  {dayEvents.length === 0 && dayTasks.length === 0 && <li className="text-xs text-muted">Nothing planned</li>}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-rule bg-rule">
          <div className="grid grid-cols-7 gap-px">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
              <div key={name} className="bg-paper-2 px-2 py-1.5 text-xs font-medium text-muted">
                {name}
              </div>
            ))}
            {days.map((day) => {
              const key = dayKey(day);
              const inMonth = day.getMonth() === anchor.getMonth();
              const dayEvents = eventsByDay.get(key) ?? [];
              const dayTasks = tasksByDay.get(key) ?? [];
              const items = [
                ...dayEvents.map((e) => ({ id: e.id, label: e.title, done: false })),
                ...dayTasks.map((t) => ({ id: t.id, label: t.title, done: t.completedAt !== null })),
              ];
              return (
                <div key={key} className={`min-h-24 bg-surface p-1.5 ${inMonth ? "" : "opacity-50"} ${key === todayKey ? "ring-1 ring-inset ring-accent" : ""}`}>
                  <button
                    type="button"
                    className="mb-1 flex w-full items-center justify-between rounded px-1 text-left text-xs text-ink hover:bg-paper-2"
                    onClick={() => {
                      setAnchor(day);
                      setMode("week");
                    }}
                    aria-label={`Open week of ${day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`}
                  >
                    <span>{day.getDate()}</span>
                    <DoneBadge tasks={dayTasks} day={day} />
                  </button>
                  <ul className="space-y-0.5">
                    {items.slice(0, MONTH_CELL_LIMIT).map((item) => (
                      <li key={`${item.id}`} className={`truncate text-xs ${item.done ? "text-muted line-through" : "text-ink"}`}>
                        {item.label}
                      </li>
                    ))}
                    {items.length > MONTH_CELL_LIMIT && <li className="text-xs text-muted">+{items.length - MONTH_CELL_LIMIT} more</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** "2 of 3 done" for a day's planned tasks. Empty when nothing is planned that day. */
function DoneBadge({ tasks, day }: { tasks: CalendarTask[]; day: Date }) {
  const dayRange: Range = { start: day, end: addDays(day, 1) };
  const { planned, done } = summarizePlanned(tasks, dayRange);
  if (planned === 0) return null;
  return (
    <span className="text-xs text-muted" title="Planned tasks done">
      {done} of {planned} done
    </span>
  );
}
