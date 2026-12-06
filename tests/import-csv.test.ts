import { describe, expect, it } from "vitest";
import { cellAt, decodeCsvBytes, ImportInputError, MAX_IMPORT_BYTES, parseCsv, readCsvTable } from "@/features/import/csv";

describe("parseCsv", () => {
  it("parses plain rows with LF and CRLF endings", () => {
    const lf = parseCsv("a,b\n1,2\n");
    const crlf = parseCsv("a,b\r\n1,2\r\n");
    expect(lf.map((r) => r.cells)).toEqual([["a", "b"], ["1", "2"]]);
    expect(crlf.map((r) => r.cells)).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("keeps commas, doubled quotes and embedded newlines inside quoted fields", () => {
    const records = parseCsv('title,notes\r\n"Buy milk, eggs","He said ""hi""\nthen left"\r\n');
    expect(records[1].cells).toEqual(["Buy milk, eggs", 'He said "hi"\nthen left']);
  });

  it("keeps a quote that appears in the middle of an unquoted field as text", () => {
    expect(parseCsv('say,ab"c\n')[0].cells).toEqual(["say", 'ab"c']);
  });

  it("handles an empty quoted field and an empty trailing field", () => {
    expect(parseCsv('"",x,\n')[0].cells).toEqual(["", "x", ""]);
  });

  it("skips blank lines and keeps the spreadsheet line numbers", () => {
    const records = parseCsv("a\n\n   \nb\n");
    expect(records.map((r) => [r.line, r.cells[0]])).toEqual([
      [1, "a"],
      [4, "b"],
    ]);
  });

  it("reports the line where a record starts when earlier fields span lines", () => {
    const records = parseCsv('"one\ntwo",x\nnext,y\n');
    expect(records.map((r) => r.line)).toEqual([1, 3]);
  });

  it("keeps the last record when the file has no trailing newline", () => {
    expect(parseCsv("a,b\n1,2").map((r) => r.cells)).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("strips a leading UTF-8 byte order mark", () => {
    expect(parseCsv("﻿title,status\nTask,open\n")[0].cells).toEqual(["title", "status"]);
  });

  it("returns short and long rows as they are; cellAt pads short rows with empty text", () => {
    const records = parseCsv("a,b,c\n1\n1,2,3,4\n");
    expect(records[1].cells).toEqual(["1"]);
    expect(cellAt(records[1].cells, 2)).toBe("");
    expect(records[2].cells).toHaveLength(4);
  });

  it("rejects an unclosed quoted field with a short message", () => {
    expect(() => parseCsv('a,"unclosed\nb,c\n')).toThrow(ImportInputError);
  });
});

describe("decodeCsvBytes", () => {
  it("decodes UTF-8 and removes a BOM", () => {
    const bytes = new TextEncoder().encode("﻿title\nCafé\n");
    expect(decodeCsvBytes(bytes)).toBe("title\nCafé\n");
  });

  it("rejects invalid UTF-8", () => {
    expect(() => decodeCsvBytes(new Uint8Array([0x74, 0x69, 0xff, 0xfe]))).toThrow(ImportInputError);
  });

  it("rejects bytes with NUL, which means a binary file", () => {
    expect(() => decodeCsvBytes(new Uint8Array([0x61, 0x00, 0x62]))).toThrow("does not look like a CSV");
  });

  it("rejects files over 1 MB", () => {
    expect(() => decodeCsvBytes(new Uint8Array(MAX_IMPORT_BYTES + 1).fill(0x61))).toThrow("larger than 1 MB");
  });
});

describe("readCsvTable", () => {
  it("returns the header and data rows", () => {
    const { headers, rows } = readCsvTable("Title,Due\nA,2026-01-01\nB,\n");
    expect(headers).toEqual(["Title", "Due"]);
    expect(rows).toHaveLength(2);
  });

  it("names blank header cells by position", () => {
    expect(readCsvTable("a,,c\n1,2,3\n").headers).toEqual(["a", "Column 2", "c"]);
  });

  it("rejects an empty file and a header-only file", () => {
    expect(() => readCsvTable("")).toThrow("empty");
    expect(() => readCsvTable("title,status\n")).toThrow("no data rows");
  });

  it("rejects more than 2000 data rows", () => {
    const body = Array.from({ length: 2001 }, (_, i) => `task ${i}`).join("\n");
    expect(() => readCsvTable(`title\n${body}\n`)).toThrow("at most 2000 rows");
  });

  it("accepts exactly 2000 data rows", () => {
    const body = Array.from({ length: 2000 }, (_, i) => `task ${i}`).join("\n");
    expect(readCsvTable(`title\n${body}\n`).rows).toHaveLength(2000);
  });
});
