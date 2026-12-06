"use client";

import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/http";
import { useToast } from "@/components/ui/toast";
import { btnPrimary, cardClass, inputClass, labelClass } from "@/components/ui/styles";
import { TextInput } from "@/components/ui/field";
import { dayKey } from "@/features/calendar/buckets";
import type { CalendarTask } from "@/types/calendar";

interface Props {
  defaultDate: Date;
  /** Open tasks in the current range, offered as link targets. */
  tasks: CalendarTask[];
  onCreated: () => void;
}

/** Builds an ISO instant from a date and an optional HH:mm, in local time. Null when the date is missing or invalid. */
function localInstant(date: string, time: string): string | null {
  if (!date) return null;
  const d = new Date(`${date}T${time || "00:00"}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function EventForm({ defaultDate, tasks, onCreated }: Props) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => dayKey(defaultDate));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [taskId, setTaskId] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openTasks = tasks.filter((t) => t.completedAt === null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!title.trim()) local.title = "Title is required.";
    if (!date) local.date = "Pick a date.";
    if (!allDay && !startTime) local.startTime = "Pick a start time.";

    const startsAt = localInstant(date, allDay ? "" : startTime);
    const endsAt = !allDay && endTime ? localInstant(date, endTime) : null;
    if (!startsAt) local.startsAt = "Pick a valid date and time.";
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      await api("/api/calendar/events", {
        body: {
          title: title.trim(),
          startsAt,
          endsAt,
          allDay,
          taskId: taskId || null,
        },
      });
      setTitle("");
      setTaskId("");
      toast.show("Event added");
      onCreated();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast.show(err instanceof ApiError ? err.message : "Could not add the event.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${cardClass} grid gap-3 p-4 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end`} aria-label="Add an event">
      <TextInput
        label="Event"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Dentist, focus block, call"
        error={errors.title}
        maxLength={200}
      />
      <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date ?? errors.startsAt} />
      <div className="grid grid-cols-2 gap-2">
        <TextInput label="Start" type="time" value={startTime} disabled={allDay} onChange={(e) => setStartTime(e.target.value)} error={errors.startTime} />
        <TextInput label="End" type="time" value={endTime} disabled={allDay} onChange={(e) => setEndTime(e.target.value)} error={errors.endsAt} />
      </div>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 accent-accent" />
          All day
        </label>
        <div>
          <label htmlFor="event-task" className={labelClass}>
            Link to a task
          </label>
          <select id="event-task" className={inputClass} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">No task</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={btnPrimary} disabled={saving}>
          {saving ? "Adding" : "Add event"}
        </button>
      </div>
    </form>
  );
}
