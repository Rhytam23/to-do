import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, errors } from "./errors";
import type { ApiErrorBody } from "@/types/api";

/** Route params as Next.js 16 passes them (a Promise). */
export type RouteContext<P extends Record<string, string> = Record<string, string>> = {
  params: Promise<P>;
};

/** Converts any thrown value into the standard JSON error response. */
export function errorResponse(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, fields: err.fields } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.length ? issue.path.join(".") : "form";
      fields[key] ??= issue.message;
    }
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Please fix the highlighted fields.", fields } },
      { status: 422 },
    );
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}

/** Wraps a route handler so every thrown error becomes a consistent JSON response. */
export function route<P extends Record<string, string> = Record<string, string>>(
  handler: (req: Request, ctx: RouteContext<P>) => Promise<Response>,
) {
  return async (req: Request, ctx: RouteContext<P>): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/**
 * Parses a JSON body, turning malformed JSON into a 400 instead of a 500.
 * The Content-Type must be JSON: a form or text body is rejected rather than parsed as JSON.
 */
export async function readJson(req: Request): Promise<unknown> {
  const type = req.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(type.trim())) {
    throw errors.badRequest("Request body must be sent as application/json.");
  }
  try {
    return await req.json();
  } catch {
    throw errors.badRequest("Request body must be valid JSON.");
  }
}

export function json<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}
