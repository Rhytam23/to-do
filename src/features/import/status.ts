/** Maps status words from a CSV to a task state. Pure. */

export type ImportStatus = "open" | "completed";

/**
 * Defaults for common words. Keys are already normalised (see normalizeStatusKey).
 * Anything not listed here must be mapped by the user, or the row is an error.
 */
export const DEFAULT_STATUS_MAP: Readonly<Record<string, ImportStatus>> = {
  open: "open",
  todo: "open",
  "to do": "open",
  "to-do": "open",
  "not started": "open",
  pending: "open",
  new: "open",
  backlog: "open",
  "in progress": "open",
  "in-progress": "open",
  doing: "open",
  ongoing: "open",
  active: "open",
  closed: "completed",
  done: "completed",
  complete: "completed",
  completed: "completed",
  finished: "completed",
  resolved: "completed",
};

/** Lower case, trimmed, with inner whitespace collapsed. "  In  Progress " becomes "in progress". */
export function normalizeStatusKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Re-keys a user-supplied map with normalised keys. Later entries win. */
export function normalizeStatusMap(map: Record<string, ImportStatus>): Record<string, ImportStatus> {
  const out: Record<string, ImportStatus> = {};
  for (const [key, status] of Object.entries(map)) {
    const normalized = normalizeStatusKey(key);
    if (normalized) out[normalized] = status;
  }
  return out;
}

/**
 * Returns the task state for a raw status cell.
 * A blank cell means open. A value missing from the map returns null, which is a row error.
 */
export function mapStatus(raw: string, map: Readonly<Record<string, ImportStatus>>): ImportStatus | null {
  const key = normalizeStatusKey(raw);
  if (key === "") return "open";
  return map[key] ?? null;
}
