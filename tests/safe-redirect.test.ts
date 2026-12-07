import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";

describe("safeNextPath", () => {
  it("keeps ordinary in-app paths, including query strings", () => {
    expect(safeNextPath("/today")).toBe("/today");
    expect(safeNextPath("/teams/abc?tab=members")).toBe("/teams/abc?tab=members");
  });

  it("falls back for missing or non-string values", () => {
    expect(safeNextPath(null)).toBe("/home");
    expect(safeNextPath(undefined)).toBe("/home");
    expect(safeNextPath("")).toBe("/home");
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(safeNextPath("//evil.example")).toBe("/home");
    expect(safeNextPath("https://evil.example")).toBe("/home");
    expect(safeNextPath("evil.example")).toBe("/home");
  });

  it("rejects backslash tricks that browsers treat as slashes", () => {
    expect(safeNextPath("/\\evil.example")).toBe("/home");
    expect(safeNextPath("/\\evil.example")).toBe("/home");
    expect(safeNextPath("/%5Cevil.example")).toBe("/%5Cevil.example");
  });

  it("rejects control characters", () => {
    expect(safeNextPath("/\tevil.example")).toBe("/home");
    expect(safeNextPath("/\nhome")).toBe("/home");
  });
});
