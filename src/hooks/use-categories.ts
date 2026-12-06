"use client";

// STUB (owner: categories slice). Replace the body; keep this exported signature.
import type { TaskCategory } from "@/types/task";

export function useCategories(): { categories: TaskCategory[] | null; error: string | null; reload: () => Promise<void> } {
  return { categories: null, error: null, reload: async () => {} };
}
