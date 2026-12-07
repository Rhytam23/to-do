import { describe, expect, it } from "vitest";
import { buildCheckpointHistory } from "@/components/tasks/checkpoint-log";
import type { CheckpointDto } from "@/services/checkpoint.service";

function cp(partial: Partial<CheckpointDto> & { id: string }): CheckpointDto {
  return {
    progress: 0,
    note: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    author: { name: null, email: "owner@example.com" },
    ...partial,
  };
}

// Fixed formatter so the tests do not depend on the machine's locale or time zone.
const fmt = (iso: string) => `formatted ${iso}`;

describe("buildCheckpointHistory", () => {
  it("returns checkpoints newest first", () => {
    const history = buildCheckpointHistory(
      [
        cp({ id: "old", createdAt: "2026-01-01T09:00:00.000Z" }),
        cp({ id: "new", createdAt: "2026-01-03T09:00:00.000Z" }),
        cp({ id: "mid", createdAt: "2026-01-02T09:00:00.000Z" }),
      ],
      fmt,
    );
    expect(history.map((h) => h.id)).toEqual(["new", "mid", "old"]);
  });

  it("breaks timestamp ties by id so the order is stable", () => {
    const same = "2026-01-01T09:00:00.000Z";
    const history = buildCheckpointHistory(
      [cp({ id: "a", createdAt: same }), cp({ id: "c", createdAt: same }), cp({ id: "b", createdAt: same })],
      fmt,
    );
    expect(history.map((h) => h.id)).toEqual(["c", "b", "a"]);
  });

  it("does not mutate the input array", () => {
    const input = [cp({ id: "a", createdAt: "2026-01-01T00:00:00.000Z" }), cp({ id: "b", createdAt: "2026-02-01T00:00:00.000Z" })];
    buildCheckpointHistory(input, fmt);
    expect(input.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("uses the author's name, then email, then a fallback", () => {
    const [named, emailOnly, blank] = buildCheckpointHistory(
      [
        cp({ id: "1", createdAt: "2026-01-03T00:00:00.000Z", author: { name: "  Ada  ", email: "ada@example.com" } }),
        cp({ id: "2", createdAt: "2026-01-02T00:00:00.000Z", author: { name: "   ", email: "bo@example.com" } }),
        cp({ id: "3", createdAt: "2026-01-01T00:00:00.000Z", author: { name: null, email: "" } }),
      ],
      fmt,
    );
    expect(named.authorLabel).toBe("Ada");
    expect(emailOnly.authorLabel).toBe("bo@example.com");
    expect(blank.authorLabel).toBe("Unknown author");
  });

  it("formats progress as a percentage and clamps it to 0-100", () => {
    const history = buildCheckpointHistory(
      [
        cp({ id: "low", progress: -5, createdAt: "2026-01-01T00:00:00.000Z" }),
        cp({ id: "high", progress: 140, createdAt: "2026-01-02T00:00:00.000Z" }),
        cp({ id: "mid", progress: 42.6, createdAt: "2026-01-03T00:00:00.000Z" }),
        cp({ id: "nan", progress: Number.NaN, createdAt: "2026-01-04T00:00:00.000Z" }),
      ],
      fmt,
    );
    const byId = Object.fromEntries(history.map((h) => [h.id, h.progressLabel]));
    expect(byId).toEqual({ low: "0%", high: "100%", mid: "43%", nan: "0%" });
  });

  it("trims notes and keeps the timestamp and formatted time", () => {
    const [item] = buildCheckpointHistory(
      [cp({ id: "x", note: "  shipped the draft \n", createdAt: "2026-03-04T10:30:00.000Z" })],
      fmt,
    );
    expect(item.note).toBe("shipped the draft");
    expect(item.timestamp).toBe("2026-03-04T10:30:00.000Z");
    expect(item.dateTimeLabel).toBe("formatted 2026-03-04T10:30:00.000Z");
  });

  it("returns an empty history for no checkpoints", () => {
    expect(buildCheckpointHistory([], fmt)).toEqual([]);
  });
});
