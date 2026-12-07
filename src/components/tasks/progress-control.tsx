"use client";

import { useId } from "react";
import { inputClass } from "@/components/ui/styles";

interface Props {
  value: number;
  onChange: (value: number) => void;
}

function clampPercent(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/** Progress as a number field and a slider, kept in step. 0 to 100. Reaching 100 completes the task on save. */
export function ProgressControl({ value, onChange }: Props) {
  const id = useId();
  const rangeId = `${id}-range`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={rangeId} className="text-sm font-medium text-ink dark:text-ink">
          Progress
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            aria-label="Progress percentage"
            min={0}
            max={100}
            step={1}
            value={value}
            onChange={(e) => onChange(clampPercent(e.target.value === "" ? 0 : Number(e.target.value)))}
            className={`${inputClass} !w-20 text-right`}
          />
          <span aria-hidden="true" className="text-sm text-muted dark:text-muted">%</span>
        </div>
      </div>
      <input
        id={rangeId}
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(clampPercent(Number(e.target.value)))}
        className="w-full accent-accent"
      />
    </div>
  );
}
