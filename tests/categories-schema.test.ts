import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, categoryCreateSchema, categoryUpdateSchema } from "@/types/category";

describe("categoryCreateSchema", () => {
  it("trims the name and lower-cases the colour", () => {
    expect(categoryCreateSchema.parse({ name: "  Work  ", color: "#ABCDEF" })).toEqual({ name: "Work", color: "#abcdef" });
  });

  it("allows the colour to be omitted", () => {
    expect(categoryCreateSchema.parse({ name: "Home" })).toEqual({ name: "Home" });
  });

  it("requires a name of 1 to 40 characters", () => {
    expect(() => categoryCreateSchema.parse({ name: "   " })).toThrow();
    expect(() => categoryCreateSchema.parse({ name: "a".repeat(40) })).not.toThrow();
    expect(() => categoryCreateSchema.parse({ name: "a".repeat(41) })).toThrow();
  });

  it("accepts only #rrggbb colours", () => {
    expect(() => categoryCreateSchema.parse({ name: "x", color: "red" })).toThrow();
    expect(() => categoryCreateSchema.parse({ name: "x", color: "#fff" })).toThrow();
    expect(() => categoryCreateSchema.parse({ name: "x", color: "#12345g" })).toThrow();
  });

  it("ships a palette of valid colours", () => {
    for (const color of CATEGORY_COLORS) {
      expect(() => categoryCreateSchema.parse({ name: "x", color })).not.toThrow();
    }
  });
});

describe("categoryUpdateSchema", () => {
  it("accepts a rename or a recolour on its own", () => {
    expect(categoryUpdateSchema.parse({ name: "Errands" })).toEqual({ name: "Errands" });
    expect(categoryUpdateSchema.parse({ color: "#10b981" })).toEqual({ color: "#10b981" });
  });

  it("rejects an empty update", () => {
    expect(() => categoryUpdateSchema.parse({})).toThrow("Nothing to update.");
  });
});
