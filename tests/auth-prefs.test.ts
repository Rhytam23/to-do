import { describe, expect, it } from "vitest";
import { asDefaultSort, asDefaultView, DEFAULT_SORTS, DEFAULT_VIEWS, profileUpdateSchema } from "@/types/user";

describe("profileUpdateSchema", () => {
  it("trims the name", () => {
    expect(profileUpdateSchema.parse({ name: "  Ada  " })).toEqual({ name: "Ada" });
  });

  it("allows an empty name, which clears it", () => {
    expect(profileUpdateSchema.parse({ name: "" })).toEqual({ name: "" });
  });

  it("allows up to 80 characters and rejects 81", () => {
    expect(() => profileUpdateSchema.parse({ name: "a".repeat(80) })).not.toThrow();
    const result = profileUpdateSchema.safeParse({ name: "a".repeat(81) });
    expect(result.success).toBe(false);
  });

  it("accepts each allowed default view and sort", () => {
    for (const defaultView of DEFAULT_VIEWS) {
      expect(profileUpdateSchema.parse({ defaultView })).toEqual({ defaultView });
    }
    for (const defaultSort of DEFAULT_SORTS) {
      expect(profileUpdateSchema.parse({ defaultSort })).toEqual({ defaultSort });
    }
  });

  it("rejects views and sorts outside the allowed lists", () => {
    expect(profileUpdateSchema.safeParse({ defaultView: "archived" }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ defaultSort: "random" }).success).toBe(false);
  });

  it("rejects an empty body", () => {
    const result = profileUpdateSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("ignores unknown keys so a client cannot set other columns", () => {
    const parsed = profileUpdateSchema.parse({ name: "Ada", passwordHash: "x", email: "evil@example.com" });
    expect(parsed).toEqual({ name: "Ada" });
  });
});

describe("stored preference narrowing", () => {
  it("keeps known values and falls back to the default for anything else", () => {
    expect(asDefaultView("upcoming")).toBe("upcoming");
    expect(asDefaultView("archived")).toBe("today");
    expect(asDefaultSort("title")).toBe("title");
    expect(asDefaultSort("")).toBe("manual");
  });
});
