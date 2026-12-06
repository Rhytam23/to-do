/*
 * Pure drag-and-drop reorder rules. No React and no database, so they can be unit-tested.
 * task-list.tsx uses dnd-kit's arrayMove, which has the same semantics as moveInList.
 */

export interface PositionUpdate {
  id: string;
  position: number;
}

/** Removes duplicate ids and keeps the first occurrence of each. */
export function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/**
 * Moves the item `fromId` to the index currently held by `toId`.
 * Returns a new array. Unknown ids, the same id twice and single-item lists leave the order
 * unchanged. Duplicate input ids are collapsed first.
 */
export function moveInList(ids: readonly string[], fromId: string, toId: string): string[] {
  const list = uniqueIds(ids);
  const from = list.indexOf(fromId);
  const to = list.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Positions to send to the server for a full manual order: 0, 1, 2 ... in list order.
 * The server (reorderTasks) only accepts the user's own open top-level tasks.
 */
export function positionsFor(ids: readonly string[]): PositionUpdate[] {
  return uniqueIds(ids).map((id, position) => ({ id, position }));
}

/**
 * Filtered or project views show only some tasks. This puts the reordered visible tasks back
 * into the full manual order: hidden tasks keep their slots, and visible tasks fill the slots
 * they already occupied, in their new order. The result is a full list that is safe to send.
 *
 * `visibleIdsAfter` must be exactly the visible tasks (no duplicates, all present in `fullIds`).
 * Otherwise the result is null and nothing should be sent.
 */
export function applyVisibleOrder(fullIds: readonly string[], visibleIdsAfter: readonly string[]): string[] | null {
  const full = uniqueIds(fullIds);
  if (new Set(visibleIdsAfter).size !== visibleIdsAfter.length) return null;
  const fullSet = new Set(full);
  if (visibleIdsAfter.some((id) => !fullSet.has(id))) return null;

  const visible = new Set(visibleIdsAfter);
  const slots: number[] = [];
  full.forEach((id, index) => {
    if (visible.has(id)) slots.push(index);
  });

  const result = [...full];
  slots.forEach((slot, i) => {
    result[slot] = visibleIdsAfter[i];
  });
  return result;
}

/**
 * Keeps each reordered task in the position slots it already occupies, in its new order.
 * Works for a filtered view: tasks not in `orderedIds` keep their positions, so they cannot
 * be pushed up or down by a reorder of a subset.
 * `currentPositions` must hold a position for every id in `orderedIds`.
 */
export function slotPositionsFor(
  orderedIds: readonly string[],
  currentPositions: ReadonlyMap<string, number>,
): PositionUpdate[] {
  const ids = uniqueIds(orderedIds);
  const slots = ids.map((id) => currentPositions.get(id) ?? 0).sort((a, b) => a - b);
  return ids.map((id, i) => ({ id, position: slots[i] }));
}
