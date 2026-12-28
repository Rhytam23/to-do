import { zoneSchema } from "@/types/schemas";
import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { AppError, errors } from "@/lib/errors";
import { ImportInputError, MAX_IMPORT_BYTES } from "@/features/import/csv";
import { rolesFieldSchema, statusMapFieldSchema, duplicateFieldSchema, importActionSchema, parseJsonField } from "@/features/import/schemas";
import { checkImport, previewImport, runImport, type ImportFileKind } from "@/services/import.service";

/** Room for multipart headers around the file. The file itself is checked against MAX_IMPORT_BYTES. */
const MULTIPART_OVERHEAD = 64 * 1024;
const MAX_BODY_BYTES = MAX_IMPORT_BYTES + MULTIPART_OVERHEAD;

/**
 * Reads the request body with a hard byte cap. A declared length over the cap is refused
 * before any byte is read, and a body that grows past the cap is cut off while streaming.
 */
async function readCappedBody(req: Request): Promise<ArrayBuffer> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new AppError(413, "BAD_REQUEST", "The file is too large. The limit is 1 MB.");
  }
  if (!req.body) throw errors.badRequest("Choose a CSV file to upload.");

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new AppError(413, "BAD_REQUEST", "The file is too large. The limit is 1 MB.");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer as ArrayBuffer;
}

/**
 * POST /api/import, multipart form data.
 *   file        the .csv file (required)
 *   action      "preview" (default): headers and the first rows, nothing written
 *               "check": dry run with `roles` and `statusMap`, nothing written
 *               "import": writes the rows, with `roles`, `statusMap` and `duplicates`
 *   roles       JSON array, one role per column
 *   statusMap   JSON object, status word to "open" | "completed"
 *   duplicates  "skip" (default) or "update"
 */
export const POST = route(async (req) => {
  const user = await requireUser();

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new AppError(415, "BAD_REQUEST", "Upload the file as multipart form data.");
  }

  const body = await readCappedBody(req);
  let form: FormData;
  try {
    form = await new Response(body, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw errors.badRequest("The upload could not be read as form data.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) throw errors.badRequest("Choose a CSV or XLSX file to upload.");
  if (file.size > MAX_IMPORT_BYTES) throw new AppError(413, "BAD_REQUEST", "The file is larger than 1 MB.");
  const name = file.name.toLowerCase();
  const kind: ImportFileKind | null = name.endsWith(".xlsx")
    ? "xlsx"
    : name.endsWith(".csv") || file.type === "text/csv"
      ? "csv"
      : null;
  if (!kind) throw errors.badRequest("Only .csv and .xlsx files can be imported.");

  const action = importActionSchema.parse(form.get("action") ?? "preview");
  const bytes = new Uint8Array(await file.arrayBuffer());

  try {
    if (action === "preview") {
      return json(await previewImport(bytes, kind));
    }

    const roles = parseJsonField(String(form.get("roles") ?? ""), rolesFieldSchema);
    const statusRaw = form.get("statusMap");
    const statusMap = statusRaw === null ? undefined : parseJsonField(String(statusRaw), statusMapFieldSchema);

    if (action === "check") {
      return json(await checkImport(bytes, kind, roles, statusMap));
    }

    const duplicates = duplicateFieldSchema.parse(form.get("duplicates") ?? "skip");
    return json(await runImport(user.id, bytes, kind, roles, statusMap, duplicates, zoneSchema.parse(form.get("timeZone") ?? "UTC")));
  } catch (err) {
    if (err instanceof ImportInputError) throw errors.badRequest(err.message);
    throw err;
  }
});
