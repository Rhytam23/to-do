import { z } from "zod";
import { ROLES } from "./roles";
import { ImportInputError } from "./csv";
import type { DuplicateStrategy } from "./rows";

/** Form fields of POST /api/import, validated with Zod. */

export const IMPORT_ACTIONS = ["preview", "check", "import"] as const;
export type ImportAction = (typeof IMPORT_ACTIONS)[number];

export const importActionSchema = z.enum(IMPORT_ACTIONS);

export const rolesFieldSchema = z.array(z.enum(ROLES)).min(1).max(100);

export const statusMapFieldSchema = z
  .record(z.string().max(100), z.enum(["open", "completed"]))
  .refine((map) => Object.keys(map).length <= 200, "Too many status values are mapped.");

export const duplicateFieldSchema = z.enum(["skip", "update"]);

/** Parses a JSON form field with a schema. Malformed JSON becomes a validation error, not a 500. */
export function parseJsonField<T>(raw: string, schema: z.ZodType<T>): T {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ImportInputError("A form field is not valid JSON.");
  }
  return schema.parse(value);
}

export type { DuplicateStrategy };
