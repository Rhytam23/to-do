"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError, toQueryString } from "@/lib/http";
import { useToast } from "@/components/ui/toast";
import { TextInput } from "@/components/ui/field";
import { btnPrimary, cardClass } from "@/components/ui/styles";
import {
  addMonths,
  monthRange,
  startOfMonth,
  startOfWeek,
  weekRange,
  type Range,
} from "@/features/calendar/buckets";
import {
  barWidth,
  countIn,
  cumulativeSeries,
  monthSummary,
  percentOf,
} from "@/features/analytics/analytics";
import type { AnalyticsResponse } from "@/types/analytics";
import { CumulativeChart } from "./cumulative-chart";

const MONTHS_SHOWN = 6;

/** Covers the last six months (including this one) so every shown week is complete. */
function analyticsRange(now: Date): Range {
  const first = startOfWeek(startOfMonth(addMonths(now, -(MONTHS_SHOWN - 1))));
  return { start: first, end: monthRange(now).end };
}

function ProgressBar({ label, done, target, detail }: { label: string; done: number; target: number | null; detail?: string }) {
  const percent = percentOf(done, target);
  const width = barWidth(percent);
  const valueText =
    target === null
      ? `${done} completed, no target set`
      : `${done} of ${target} completed, ${percent}%`;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="text-muted">
          {target === null ? `${done} done, no target` : `${done} of ${target} · ${percent}%`}
          {detail ? ` · ${detail}` : ""}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={width}
        aria-valuetext={valueText}
        className="h-2.5 w-full overflow-hidden rounded-full bg-paper-2"
      >
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${width}%` }} />
      </div>
      {percent !== null && percent > 100 && <p className="text-xs text-muted">Above target: bar shows full.</p>}
    </div>
  );
}

function monthLabel(d: Date): string {
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function AnalyticsView() {
  const toast = useToast();
  const [now] = useState(() => new Date());
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const range = useMemo(() => analyticsRange(now), [now]);
  const fromIso = range.start.toISOString();
  const toIso = range.end.toISOString();

  useEffect(() => {
    const controller = new AbortController();
    api<AnalyticsResponse>(`/api/analytics${toQueryString({ from: fromIso, to: toIso })}`, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiError ? err.message : "Could not load analytics.");
      });
    return () => controller.abort();
  }, [fromIso, toIso, reloadKey]);

  const completedAt = useMemo(() => data?.completedAt ?? [], [data]);
  const thisWeek = weekRange(now);
  const weekDone = countIn(completedAt, thisWeek);
  const months = useMemo(
    () => Array.from({ length: MONTHS_SHOWN }, (_, i) => monthSummary(completedAt, addMonths(now, -i))),
    [completedAt, now],
  );
  const currentSeries = useMemo(() => cumulativeSeries(completedAt, monthRange(now)), [completedAt, now]);

  return (
    <div className="settle mx-auto w-full max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-4xl font-normal tracking-tight text-ink">Analytics</h1>
        <p className="mt-1 text-sm text-muted">Completed tasks against your weekly and monthly targets.</p>
      </header>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {data && (
        <>
          <TargetsForm
            weeklyTarget={data.weeklyTarget}
            monthlyTarget={data.monthlyTarget}
            onSaved={(targets) => {
              setData((d) => (d ? { ...d, ...targets } : d));
              toast.show("Targets saved");
              setReloadKey((k) => k + 1);
            }}
          />

          <section className={`${cardClass} space-y-5 p-5`} aria-labelledby="this-week-heading">
            <h2 id="this-week-heading" className="text-lg font-medium text-ink">
              This week
            </h2>
            <ProgressBar label="Weekly completion" done={weekDone} target={data.weeklyTarget} />
          </section>

          <section className={`${cardClass} space-y-5 p-5`} aria-labelledby="months-heading">
            <h2 id="months-heading" className="text-lg font-medium text-ink">
              Months
            </h2>
            {months.map((m) => (
              <div key={m.monthStart.toISOString()} className="space-y-3 border-t border-rule pt-4 first:border-t-0 first:pt-0">
                <ProgressBar label={monthLabel(m.monthStart)} done={m.total} target={data.monthlyTarget} />
                {m.weeks.length > 0 && (
                  <ul className="grid gap-1 text-sm text-muted sm:grid-cols-2">
                    {m.weeks.map((w) => (
                      <li key={w.weekStart.toISOString()} className="flex justify-between gap-3">
                        <span>Week of {w.weekStart.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                        <span className="text-ink">{w.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>

          <section className={`${cardClass} space-y-4 p-5`} aria-labelledby="chart-heading">
            <h2 id="chart-heading" className="text-lg font-medium text-ink">
              Cumulative completions, {monthLabel(now)}
            </h2>
            <CumulativeChart points={currentSeries} target={data.monthlyTarget} period={monthLabel(now)} />
          </section>
        </>
      )}
      {!data && !error && <p className="text-sm text-muted">Loading</p>}
    </div>
  );
}

function parseTarget(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < 1 || n > 1000) return "invalid";
  return n;
}

function TargetsForm({
  weeklyTarget,
  monthlyTarget,
  onSaved,
}: {
  weeklyTarget: number | null;
  monthlyTarget: number | null;
  onSaved: (targets: { weeklyTarget: number | null; monthlyTarget: number | null }) => void;
}) {
  const [weekly, setWeekly] = useState(weeklyTarget?.toString() ?? "");
  const [monthly, setMonthly] = useState(monthlyTarget?.toString() ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const w = parseTarget(weekly);
    const m = parseTarget(monthly);
    const local: Record<string, string> = {};
    if (w === "invalid") local.weeklyTarget = "Enter a whole number from 1 to 1000, or leave it empty.";
    if (m === "invalid") local.monthlyTarget = "Enter a whole number from 1 to 1000, or leave it empty.";
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const res = await api<{ weeklyTarget: number | null; monthlyTarget: number | null }>("/api/analytics/targets", {
        method: "PATCH",
        body: { weeklyTarget: w === "invalid" ? null : w, monthlyTarget: m === "invalid" ? null : m },
      });
      onSaved(res);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else setErrors({ form: err instanceof ApiError ? err.message : "Could not save the targets." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${cardClass} grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end`} aria-label="Targets">
      <TextInput
        label="Weekly target"
        inputMode="numeric"
        value={weekly}
        placeholder="No target"
        onChange={(e) => setWeekly(e.target.value)}
        error={errors.weeklyTarget}
        hint="Completed tasks per week, 1 to 1000"
      />
      <TextInput
        label="Monthly target"
        inputMode="numeric"
        value={monthly}
        placeholder="No target"
        onChange={(e) => setMonthly(e.target.value)}
        error={errors.monthlyTarget}
        hint="Completed tasks per month, 1 to 1000"
      />
      <button type="submit" className={btnPrimary} disabled={saving}>
        {saving ? "Saving" : "Save targets"}
      </button>
      {errors.form && (
        <p role="alert" className="text-sm text-danger sm:col-span-3">
          {errors.form}
        </p>
      )}
    </form>
  );
}
