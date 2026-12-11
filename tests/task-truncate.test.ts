import { describe, expect, it } from "vitest";
import { truncateList } from "@/features/tasks/truncate";

describe("truncateList", () => {
  it("returns 1000 rows as not truncated", () => {
    const rows = Array.from({ length: 1000 }, (_, i) => i);

    const result = truncateList(rows, 1000);

    expect(result.truncated).toBe(false);
    expect(result.items).toHaveLength(1000);
    expect(result.items[0]).toBe(0);
    expect(result.items[999]).toBe(999);
  });

  it("returns 1001 rows as truncated to the first 1000", () => {
    const rows = Array.from({ length: 1001 }, (_, i) => i);

    const result = truncateList(rows, 1000);

    expect(result.truncated).toBe(true);
    expect(result.items).toHaveLength(1000);
    expect(result.items[0]).toBe(0);
    expect(result.items[999]).toBe(999);
  });
});
