import { describe, expect, it } from "vitest";
import { applyVisibleOrder, moveInList, positionsFor, slotPositionsFor as slots, uniqueIds } from "@/features/tasks/reorder";

describe("moveInList", () => {
  const ids = ["a", "b", "c", "d"];

  it("moves an item up", () => {
    expect(moveInList(ids, "c", "a")).toEqual(["c", "a", "b", "d"]);
  });

  it("moves an item down", () => {
    expect(moveInList(ids, "a", "c")).toEqual(["b", "c", "a", "d"]);
  });

  it("matches dnd-kit arrayMove for adjacent moves", () => {
    expect(moveInList(ids, "a", "b")).toEqual(["b", "a", "c", "d"]);
    expect(moveInList(ids, "b", "a")).toEqual(["b", "a", "c", "d"]);
  });

  it("leaves the order alone when dropped on the same position", () => {
    expect(moveInList(ids, "b", "b")).toEqual(ids);
  });

  it("ignores unknown ids", () => {
    expect(moveInList(ids, "zzz", "a")).toEqual(ids);
    expect(moveInList(ids, "a", "zzz")).toEqual(ids);
  });

  it("returns a new array and does not mutate the input", () => {
    const input = ["a", "b", "c"];
    const out = moveInList(input, "a", "c");
    expect(out).not.toBe(input);
    expect(input).toEqual(["a", "b", "c"]);
  });

  it("handles a single item", () => {
    expect(moveInList(["only"], "only", "only")).toEqual(["only"]);
    expect(moveInList(["only"], "only", "other")).toEqual(["only"]);
  });

  it("collapses duplicate input ids, keeping the first occurrence", () => {
    expect(moveInList(["a", "b", "a", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(moveInList(["a", "a"], "a", "a")).toEqual(["a"]);
  });

  it("handles an empty list", () => {
    expect(moveInList([], "a", "b")).toEqual([]);
  });
});

describe("positionsFor", () => {
  it("numbers the ids 0..n-1 in list order", () => {
    expect(positionsFor(["x", "y", "z"])).toEqual([
      { id: "x", position: 0 },
      { id: "y", position: 1 },
      { id: "z", position: 2 },
    ]);
  });

  it("does not send an id twice", () => {
    expect(positionsFor(["x", "x", "y"])).toEqual([
      { id: "x", position: 0 },
      { id: "y", position: 1 },
    ]);
  });

  it("returns an empty list for no ids", () => {
    expect(positionsFor([])).toEqual([]);
    expect(uniqueIds([])).toEqual([]);
  });
});

describe("applyVisibleOrder", () => {
  // Full manual order, with the project view showing only b and d.
  const full = ["a", "b", "c", "d"];

  it("keeps hidden tasks in their slots and reorders the visible ones", () => {
    // Visible tasks are b and d. Move d above b.
    const visibleAfter = moveInList(["b", "d"], "d", "b");
    expect(applyVisibleOrder(full, visibleAfter)).toEqual(["a", "d", "c", "b"]);
  });

  it("returns the same order when the visible tasks did not move", () => {
    expect(applyVisibleOrder(full, ["b", "d"])).toEqual(full);
  });

  it("works when every task is visible", () => {
    expect(applyVisibleOrder(full, ["d", "c", "b", "a"])).toEqual(["d", "c", "b", "a"]);
  });

  it("returns null when visible ids are missing from the full list", () => {
    expect(applyVisibleOrder(full, ["b", "zzz"])).toBeNull();
  });

  it("returns null when a visible id is repeated", () => {
    expect(applyVisibleOrder(full, ["b", "b"])).toBeNull();
  });

  it("handles an empty visible list by returning the full order", () => {
    expect(applyVisibleOrder(full, [])).toEqual(full);
  });
});

describe("slotPositionsFor", () => {
  it("reuses the slots the reordered tasks already hold", () => {
    // Full order a,x,b,y,c with positions 0..4. The visible tasks are a, b, c.
    const current = new Map([["a", 0], ["b", 2], ["c", 4]]);
    expect(slots(["c", "a", "b"], current)).toEqual([
      { id: "c", position: 0 },
      { id: "a", position: 2 },
      { id: "b", position: 4 },
    ]);
  });

  it("does not collide with hidden tasks' positions", () => {
    const current = new Map([["a", 1], ["b", 3]]);
    const out = slots(["b", "a"], current);
    expect(out.map((u) => u.position).sort()).toEqual([1, 3]);
  });
});
