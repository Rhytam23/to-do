"use client";

import { useEffect, useId, useState } from "react";
import { btnSecondary, inputClass, labelClass } from "@/components/ui/styles";

type CopyStatus = "idle" | "copied" | "failed";

/** How long the "Copied" message stays on screen. */
const STATUS_MS = 2500;

/**
 * A read-only value with a Copy button. The value stays selectable, so the text can still be copied by
 * hand when the browser refuses clipboard access. The status is announced through a live region.
 */
export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  const [status, setStatus] = useState<CopyStatus>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), STATUS_MS);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  const message =
    status === "copied"
      ? "Copied."
      : status === "failed"
        ? "Could not copy. Select the text and copy it yourself."
        : "";

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="flex gap-2">
        <input id={id} readOnly value={value} onFocus={(e) => e.currentTarget.select()} className={`${inputClass} font-mono text-xs`} />
        <button type="button" onClick={copy} className={`${btnSecondary} shrink-0`}>
          Copy
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-1 min-h-4 text-xs text-muted">
        {message}
      </p>
    </div>
  );
}
