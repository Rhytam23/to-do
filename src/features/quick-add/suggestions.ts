/*
 * What quick-add suggests for a task that is about to be added (issue #153 slice).
 * Pure: the caller passes the clock. Confidence is never returned to the UI, only the reason.
 */

import type { Priority } from "@/types/task";
import { suggestList } from "@/features/tasks/list-inference";
import { suggestPriority } from "@/features/tasks/priority-suggestion";

export interface QuickAddSuggestions {
  list?: { name: string; reason: string };
  priority?: { value: Priority; reason: string };
}

export function quickAddSuggestions(
  draft: { title: string; dueAt: Date | null; dueHasTime: boolean; priority: Priority | null },
  options: { listChosen: boolean; now: Date; dayStart: Date },
): QuickAddSuggestions {
  const out: QuickAddSuggestions = {};

  // The server only places a task by its title when no list was chosen.
  if (!options.listChosen) {
    const list = suggestList(draft.title);
    if (list) out.list = { name: list.value, reason: list.reason };
  }

  // The server only suggests a priority when none was typed.
  if (draft.priority === null && draft.dueAt) {
    const priority = suggestPriority({ dueAt: draft.dueAt, dueHasTime: draft.dueHasTime }, options.now, options.dayStart);
    if (priority) out.priority = { value: priority.priority, reason: priority.reason };
  }

  return out;
}
