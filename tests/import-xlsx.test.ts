import { describe, expect, it } from "vitest";
import { ImportInputError } from "@/features/import/csv";
import { cellToText, readXlsxRecords } from "@/features/import/xlsx";

describe("cellToText", () => {
  it("turns each spreadsheet cell into text", () => {
    expect(cellToText(null)).toBe("");
    expect(cellToText(undefined)).toBe("");
    expect(cellToText("Write report")).toBe("Write report");
    expect(cellToText(3)).toBe("3");
    expect(cellToText(true)).toBe("true");
  });

  it("writes a date cell as YYYY-MM-DD", () => {
    expect(cellToText(new Date("2026-12-31T00:00:00.000Z"))).toBe("2026-12-31");
  });
});

describe("readXlsxRecords", () => {
  it("rejects bytes that are not a zip archive", async () => {
    const csvText = new TextEncoder().encode("Title,Priority\nA,1\n");
    await expect(readXlsxRecords(csvText)).rejects.toBeInstanceOf(ImportInputError);
  });

  it("rejects a zip signature followed by a broken workbook", async () => {
    const fake = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
    await expect(readXlsxRecords(fake)).rejects.toBeInstanceOf(ImportInputError);
  });
});
