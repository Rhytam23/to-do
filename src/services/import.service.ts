import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { cellAt, ImportInputError, readCsvTable, decodeCsvBytes, tableFromRecords, type CsvRecord } from "@/features/import/csv";
import { readXlsxRecords } from "@/features/import/xlsx";
import { checkRoles, suggestRoles, type ColumnRole, indexOfRole } from "@/features/import/roles";
import {
  DEFAULT_STATUS_MAP,
  normalizeStatusMap,
  type ImportStatus,
} from "@/features/import/status";
import {
  decideWrite,
  statusValuesOf,
  validateRecords,
  type DuplicateStrategy,
  type ImportRow,
  type RowError,
  type ValidationResult,
} from "@/features/import/rows";
import { resolveCompletion } from "@/features/tasks/completion";
import { createProject } from "@/services/project.service";

/*
 * CSV import. The preview and check steps only read the file. Only runImport writes.
 *
 * runImport is a partial import: valid rows are written in small parallel batches and invalid rows are
 * listed in the result, not rolled back. Each row is written in its own Prisma write, so a
 * failed row does not undo the others. Re-running the same file is safe, because every row
 * has a stable importKey guarded by the unique (userId, importKey) constraint.
 */

const PREVIEW_ROWS = 5;

/** Task writes in flight at once during runImport. Keeps the database pool busy without flooding it. */
export const WRITE_BATCH_SIZE = 8;

interface PendingWrite {
  row: ImportRow;
  kind: "created" | "updated";
  run: () => Promise<{ id: string; completedAt: Date | null }>;
}

export type ImportFileKind = "csv" | "xlsx";

/** Reads the file into headers and rows, and turns feature-level input problems into the API error type. */
async function readTable(bytes: Uint8Array, kind: ImportFileKind) {
  try {
    if (kind === "xlsx") return tableFromRecords(await readXlsxRecords(bytes));
    return readCsvTable(decodeCsvBytes(bytes));
  } catch (err) {
    if (err instanceof ImportInputError) throw errors.badRequest(err.message);
    throw err;
  }
}

export interface ImportPreview {
  headers: string[];
  /** The first rows of the file, padded to the header width. Nothing is written. */
  sample: string[][];
  rowCount: number;
  roles: ColumnRole[];
}

export async function previewImport(bytes: Uint8Array, kind: ImportFileKind = "csv"): Promise<ImportPreview> {
  const { headers, rows } = await readTable(bytes, kind);
  return {
    headers,
    sample: rows
      .slice(0, PREVIEW_ROWS)
      .map((r: CsvRecord) => headers.map((_, i) => cellAt(r.cells, i))),
    rowCount: rows.length,
    roles: suggestRoles(headers),
  };
}

interface Prepared {
  headers: string[];
  rows: CsvRecord[];
  effectiveMap: Record<string, ImportStatus>;
  validation: ValidationResult;
}

/** Shared by check and import: read, check the mapping, validate every row. */
async function prepare(
  bytes: Uint8Array,
  kind: ImportFileKind,
  roles: ColumnRole[],
  statusMap: Record<string, ImportStatus> | undefined,
): Promise<Prepared> {
  const { headers, rows } = await readTable(bytes, kind);
  const roleError = checkRoles(roles, headers.length);
  if (roleError) throw errors.validation(roleError, { roles: roleError });

  const effectiveMap = statusMap ? normalizeStatusMap(statusMap) : { ...DEFAULT_STATUS_MAP };
  const validation = validateRecords(rows, roles, effectiveMap);
  return { headers, rows, effectiveMap, validation };
}

export interface ImportCheck {
  rowCount: number;
  validCount: number;
  errors: RowError[];
  /** Distinct status words, with the state each maps to (null when unmapped). Empty when no status column. */
  statusValues: { key: string; label: string; count: number; mapped: ImportStatus | null }[];
  /** The status map in effect, so the client can send it back unchanged. */
  statusMap: Record<string, ImportStatus>;
}

/** Dry run: reports what an import would do. Writes nothing. */
export async function checkImport(
  bytes: Uint8Array,
  kind: ImportFileKind,
  roles: ColumnRole[],
  statusMap: Record<string, ImportStatus> | undefined,
): Promise<ImportCheck> {
  const { rows, effectiveMap, validation } = await prepare(bytes, kind, roles, statusMap);
  return {
    rowCount: rows.length,
    validCount: validation.valid.length,
    errors: validation.errors,
    statusValues: statusValuesOf(rows, roles).map((v) => ({ ...v, mapped: effectiveMap[v.key] ?? null })),
    statusMap: effectiveMap,
  };
}

export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  /** Rows that were invalid or could not be saved. */
  failed: number;
  errors: RowError[];
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export async function runImport(
  userId: string,
  bytes: Uint8Array,
  kind: ImportFileKind,
  roles: ColumnRole[],
  statusMap: Record<string, ImportStatus> | undefined,
  strategy: DuplicateStrategy,
): Promise<ImportResult> {
  const { validation } = await prepare(bytes, kind, roles, statusMap);

  const result: ImportResult = {
    created: 0,
    updated: 0,
    skipped: 0,
    failed: validation.errors.length,
    errors: [...validation.errors],
  };

  const has = (role: ColumnRole) => indexOfRole(roles, role) !== -1;
  function statusFields(status: ImportStatus, previous: Date | null) {
    const { completedAt, progress } = resolveCompletion(
      { completedAt: previous, progress: 0 }, { completed: status === "completed" }, new Date(),
    );
    // Preserve in-progress work when importing another open status.
    if (!previous && !completedAt) return {};
    return {
      completedAt, progress,
      ...(previous && completedAt ? {} : { completionRecordedAt: completedAt, completionBackdated: false }),
    };
  }
  const hasStatus = has("status");
  const hasTags = has("tags");
  const hasList = has("list");
  const hasDue = has("dueDate");
  const hasPriority = has("priority");

  // Existing tasks with any of the keys in this file. One query, not one per row.
  const keys = validation.valid.map((r) => r.importKey);
  const existingRows = keys.length
    ? await prisma.task.findMany({
        where: { userId, teamId: null, importKey: { in: keys } },
        select: { id: true, importKey: true, deletedAt: true, completedAt: true },
      })
    : [];
  const byKey = new Map<string, { id: string; deleted: boolean; completedAt: Date | null }>();
  for (const row of existingRows) {
    if (row.importKey) byKey.set(row.importKey, { id: row.id, deleted: row.deletedAt !== null, completedAt: row.completedAt });
  }

  // Lists: case-insensitive match against the user's own projects, created when missing.
  const projectIds = new Map<string, string>();
  if (hasList) {
    const projects = await prisma.project.findMany({ where: { userId }, select: { id: true, name: true }, orderBy: { position: "asc" } });
    for (const p of projects) {
      const key = p.name.toLowerCase();
      if (!projectIds.has(key)) projectIds.set(key, p.id);
    }
  }
  const resolveProject = async (name: string | null): Promise<string | null> => {
    if (!name) return null;
    const key = name.toLowerCase();
    const known = projectIds.get(key);
    if (known) return known;
    const created = await createProject(userId, { name });
    projectIds.set(key, created.id);
    return created.id;
  };

  const tagIds = new Map<string, string>();
  const resolveTags = async (names: string[]): Promise<{ tagId: string }[]> => {
    const ids: { tagId: string }[] = [];
    for (const name of names) {
      let id = tagIds.get(name);
      if (!id) {
        const tag = await prisma.tag.upsert({
          where: { userId_name: { userId, name } },
          create: { userId, name },
          update: {},
          select: { id: true },
        });
        id = tag.id;
        tagIds.set(name, id);
      }
      ids.push({ tagId: id });
    }
    return ids;
  };

  const agg = await prisma.task.aggregate({
    where: { userId, teamId: null, parentId: null, deletedAt: null },
    _max: { position: true },
  });
  let nextPosition = (agg._max.position ?? -1) + 1;

  // Rows are handled in file order, so a repeated row in the same file sees the one before it.
  // Writes run in small batches. A batch never holds two rows with the same importKey, so a
  // repeated row waits for the batch before it and then sees that row in byKey.
  let batch: PendingWrite[] = [];
  let batchKeys = new Set<string>();

  const flush = async () => {
    const outcomes = await Promise.allSettled(batch.map((w) => w.run()));
    outcomes.forEach((outcome, i) => {
      const write = batch[i];
      if (outcome.status === "fulfilled") {
        byKey.set(write.row.importKey, { id: outcome.value.id, deleted: false, completedAt: outcome.value.completedAt });
        if (write.kind === "created") result.created++;
        else result.updated++;
      } else {
        result.failed++;
        result.errors.push({
          line: write.row.line,
          reasons: [
            isUniqueViolation(outcome.reason)
              ? "This row was imported by another request at the same time. Run the import again."
              : "This row could not be saved.",
          ],
        });
      }
    });
    batch = [];
    batchKeys = new Set();
  };

  for (const row of validation.valid) {
    if (batch.length >= WRITE_BATCH_SIZE || batchKeys.has(row.importKey)) await flush();

    const existing = byKey.get(row.importKey) ?? null;
    const decision = decideWrite(existing, strategy);
    if (decision === "skip") {
      result.skipped++;
      continue;
    }

    try {
      // Lists and tags are resolved here, in file order, so parallel writes never create one twice.
      const projectId = hasList ? await resolveProject(row.list) : undefined;
      const tags = hasTags ? await resolveTags(row.tags) : undefined;
      const dueAt = hasDue ? toDueAt(row) : undefined;

      if (decision === "create") {
        const position = nextPosition++;
        batch.push({
          row,
          kind: "created",
          run: async () => {
            const created = await prisma.task.create({
              data: {
                userId,
                title: row.title,
                notes: "",
                projectId: projectId ?? null,
                dueAt: dueAt ?? null,
                dueHasTime: false,
                priority: row.priority,
                ...statusFields(row.status, null),
                position,
                importKey: row.importKey,
                tags: { create: tags ?? [] },
              },
              select: { id: true, completedAt: true },
            });
            return created;
          },
        });
      } else if (existing) {
        // Overwrite the fields that the file provides. Unmapped columns leave the task alone.
        const data: Prisma.TaskUncheckedUpdateInput = { title: row.title };
        if (hasPriority) data.priority = row.priority;
        if (hasDue) {
          data.dueAt = dueAt ?? null;
          data.dueHasTime = false;
        }
        if (hasList) data.projectId = projectId ?? null;
        if (hasStatus) {
          Object.assign(data, statusFields(row.status, existing.completedAt));
        }
        if (hasTags) data.tags = { deleteMany: {}, create: tags ?? [] };

        const id = existing.id;
        batch.push({
          row,
          kind: "updated",
          run: async () => {
            const updated = await prisma.task.update({ where: { id }, data, select: { completedAt: true } });
            return { id, completedAt: updated.completedAt };
          },
        });
      }
      batchKeys.add(row.importKey);
    } catch (err) {
      result.failed++;
      result.errors.push({
        line: row.line,
        reasons: [
          isUniqueViolation(err)
            ? "This row was imported by another request at the same time. Run the import again."
            : "This row could not be saved.",
        ],
      });
    }
  }
  await flush();

  result.errors.sort((a, b) => a.line - b.line);
  return result;
}

/** A date-only value is stored as UTC midnight with dueHasTime false. */
function toDueAt(row: ImportRow): Date | null {
  return row.dueDate ? new Date(`${row.dueDate}T00:00:00.000Z`) : null;
}
