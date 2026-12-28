import { ApiError } from "@/lib/http";
import type { TeamRole } from "@/features/teams/roles";

/** The server's message when it has one, so the UI shows what the server decided. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Something went wrong. Please try again.";
}

export function fieldErrorsOf(err: unknown): Record<string, string> {
  return err instanceof ApiError ? (err.fields ?? {}) : {};
}

export function roleLabel(role: TeamRole): string {
  return role === "lead" ? "Lead" : "Member";
}

export const sectionClass = "rounded-sm border border-rule bg-surface p-5";
export const sectionTitleClass = "mb-4 text-base font-semibold text-ink";
export const smallButtonClass =
  "rounded-md px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-paper-2 hover:text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent";
export const selectClass =
  "min-w-0 max-w-full rounded-md border border-rule bg-surface px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";
