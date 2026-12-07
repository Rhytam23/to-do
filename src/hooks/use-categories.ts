"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/http";
import type { TaskCategory } from "@/types/task";

/** Fired after any category change, so every mounted picker and manager reloads. */
export const CATEGORIES_CHANGED = "categories:changed";

export function emitCategoriesChanged() {
  window.dispatchEvent(new Event(CATEGORIES_CHANGED));
}

/** Fetches the list. State is only set in the promise callbacks, never synchronously. */
function loadCategories(): Promise<{ categories: TaskCategory[] | null; error: string | null }> {
  return api<{ categories: TaskCategory[] }>("/api/categories")
    .then((data) => ({ categories: data.categories, error: null }))
    .catch((err: unknown) => ({
      categories: null,
      error: err instanceof Error ? err.message : "Categories could not be loaded.",
    }));
}

/** The user's categories. Reloads when any category changes elsewhere on the page. */
export function useCategories(): { categories: TaskCategory[] | null; error: string | null; reload: () => Promise<void> } {
  const [categories, setCategories] = useState<TaskCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((result: { categories: TaskCategory[] | null; error: string | null }) => {
    if (result.error === null) setCategories(result.categories);
    setError(result.error);
  }, []);

  const reload = useCallback(async () => {
    apply(await loadCategories());
  }, [apply]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void loadCategories().then((result) => {
        if (active) apply(result);
      });
    };
    refresh();
    window.addEventListener(CATEGORIES_CHANGED, refresh);
    return () => {
      active = false;
      window.removeEventListener(CATEGORIES_CHANGED, refresh);
    };
  }, [apply]);

  return { categories, error, reload };
}
