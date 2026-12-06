import { createHash } from "node:crypto";
import { cellAt, type CsvRecord } from "./csv";
import { indexOfRole, type ColumnRole } from "./roles";
import { mapStatus, normalizeStatusKey, type ImportStatus } from "./status";

/*
 * Row validation and the duplicate decision. Pure: no database access.
 * The limits match the rest of the app (src/types/schemas.ts).
 */

export const TITLE_MAX = 200;
export const LIST_MAX = 60;
export const TAG_MAX_LENGTH = 40;
export const TAGS_MAX = 20;
export const ID_MAX = 200;

export type ImportPriority = "low" | "medium" | "high";

export interface ImportRow {
  /** Spreadsheet row number of the record in the file (header is row 1). */
  line: number;
  title: string;
  /** Calendar date as YYYY-MM-DD, or null when there is no due date. */
  dueDate: string | null;
  priority: ImportPriority;
  /** Project name as written in the file, or null for the Inbox. */
  list: string | null;
  tags: string[];
  status: ImportStatus;
  /** Value of the ID column, when one is mapped. */
  idValue: string | null;
  importKey: string;
}

export interface RowError {
  line: number;
  reasons: string[];
}

export interface ValidationResult {
  valid: ImportRow[];
  errors: RowError[];
}

export type DuplicateStrategy = "skip" | "update";

/* ---------- field parsers ---------- */

const DATE_PATTERN = /^(\d{4})[-/](\d{2})[-/](\d{2})$/;

/**
 * Accepts YYYY-MM-DD or YYYY/MM/DD and checks that the calendar date exists.
 * Other formats are rejected rather than guessed, because 03/04/2026 is ambiguous.
 */
export function parseDueDate(raw: string): { ok: true; value: string | null } | { ok: false } {
  const text = raw.trim();
  if (text === "") return { ok: true, value: null };
  const match = DATE_PATTERN.exec(text);
  if (!match) return { ok: false };
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!real) return { ok: false };
  return { ok: true, value: `${match[1]}-${match[2]}-${match[3]}` };
}

const PRIORITY_WORDS: Record<string, ImportPriority> = {
  low: "low",
  medium: "medium",
  med: "medium",
  high: "high",
};

/** Blank means medium, the app default. Returns null for an unknown word. */
export function parsePriority(raw: string): ImportPriority | null {
  const key = raw.trim().toLowerCase();
  if (key === "") return "medium";
  return PRIORITY_WORDS[key] ?? null;
}

/** Splits on ";" or ",", then normalises like the app's tags (trimmed, lower case, unique). */
export function splitTags(raw: string): string[] {
  const names = raw
    .split(/[;,]/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t !== "");
  return [...new Set(names)];
}

/* ---------- duplicate key ---------- */

/** Trim, collapse inner whitespace, lower case. Used for every text part of the key. */
function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Stable key for a row. With an ID column the key is the ID alone, so a changed title
 * still matches. Without one it is the normalised title, due date and list, so the same
 * row imported twice gets the same key. A version prefix lets the scheme change later.
 */
export function computeImportKey(row: { title: string; dueDate: string | null; list: string | null; idValue: string | null }): string {
  const payload =
    row.idValue !== null
      ? ["v1", "id", row.idValue]
      : ["v1", "content", normalizeText(row.title), row.dueDate ?? "", normalizeText(row.list ?? "")];
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

/* ---------- row validation ---------- */

/** Validates every record against the column roles. Each row lists all of its problems, not just the first. */
export function validateRecords(
  records: CsvRecord[],
  roles: ColumnRole[],
  statusMap: Readonly<Record<string, ImportStatus>>,
): ValidationResult {
  const at = (role: ColumnRole) => indexOfRole(roles, role);
  const has = (role: ColumnRole) => at(role) !== -1;
  const valid: ImportRow[] = [];
  const errors: RowError[] = [];

  for (const record of records) {
    const reasons: string[] = [];
    const get = (role: ColumnRole) => (has(role) ? cellAt(record.cells, at(role)) : "");

    const title = get("title").trim();
    if (title === "") reasons.push("Title is missing.");
    else if (title.length > TITLE_MAX) reasons.push(`Title is longer than ${TITLE_MAX} characters.`);

    let dueDate: string | null = null;
    if (has("dueDate")) {
      const raw = get("dueDate");
      const parsed = parseDueDate(raw);
      if (parsed.ok) dueDate = parsed.value;
      else reasons.push(`Due date "${excerpt(raw)}" is not a date. Use YYYY-MM-DD.`);
    }

    let priority: ImportPriority = "medium";
    if (has("priority")) {
      const raw = get("priority");
      const parsed = parsePriority(raw);
      if (parsed) priority = parsed;
      else reasons.push(`Priority "${excerpt(raw)}" is not known. Use low, medium or high.`);
    }

    let list: string | null = null;
    if (has("list")) {
      const name = get("list").trim();
      if (name.length > LIST_MAX) reasons.push(`List name is longer than ${LIST_MAX} characters.`);
      else if (name !== "") list = name;
    }

    let tags: string[] = [];
    if (has("tags")) {
      tags = splitTags(get("tags"));
      if (tags.some((t) => t.length > TAG_MAX_LENGTH)) {
        reasons.push(`Tags must be ${TAG_MAX_LENGTH} characters or fewer.`);
      }
      if (tags.length > TAGS_MAX) reasons.push(`Use at most ${TAGS_MAX} tags per task.`);
    }

    let status: ImportStatus = "open";
    if (has("status")) {
      const raw = get("status");
      const mapped = mapStatus(raw, statusMap);
      if (mapped) status = mapped;
      else reasons.push(`Status "${excerpt(raw)}" is not mapped to open or completed.`);
    }

    let idValue: string | null = null;
    if (has("id")) {
      const id = get("id").trim();
      if (id === "") reasons.push("ID is missing.");
      else if (id.length > ID_MAX) reasons.push(`ID is longer than ${ID_MAX} characters.`);
      else idValue = id;
    }

    if (reasons.length > 0) {
      errors.push({ line: record.line, reasons });
      continue;
    }

    valid.push({
      line: record.line,
      title,
      dueDate,
      priority,
      list,
      tags,
      status,
      idValue,
      importKey: computeImportKey({ title, dueDate, list, idValue }),
    });
  }

  return { valid, errors };
}

/** Shortens a raw cell for an error message so file contents are never echoed in full. */
export function excerpt(raw: string): string {
  const text = raw.trim();
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

/** Distinct status words in the status column, with how many rows use each. */
export function statusValuesOf(
  records: CsvRecord[],
  roles: ColumnRole[],
): { key: string; label: string; count: number }[] {
  const idx = indexOfRole(roles, "status");
  if (idx === -1) return [];
  const found = new Map<string, { key: string; label: string; count: number }>();
  for (const record of records) {
    const label = cellAt(record.cells, idx).trim();
    const key = normalizeStatusKey(label);
    const entry = found.get(key);
    if (entry) entry.count++;
    else found.set(key, { key, label: label || "(blank)", count: 1 });
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/* ---------- duplicate decision ---------- */

export type WriteDecision = "create" | "update" | "skip";

/**
 * What to do with a row, given the existing task with the same key (if any).
 * Trashed tasks are never restored or changed by an import: the row is skipped.
 */
export function decideWrite(
  existing: { deleted: boolean } | null,
  strategy: DuplicateStrategy,
): WriteDecision {
  if (!existing) return "create";
  if (existing.deleted) return "skip";
  return strategy === "update" ? "update" : "skip";
}
