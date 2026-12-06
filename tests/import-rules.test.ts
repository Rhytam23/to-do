import { describe, expect, it } from "vitest";
import { parseCsv } from "@/features/import/csv";
import { checkRoles, suggestRoles, type ColumnRole } from "@/features/import/roles";
import { DEFAULT_STATUS_MAP, mapStatus, normalizeStatusMap, normalizeStatusKey } from "@/features/import/status";
import {
  computeImportKey,
  decideWrite,
  parseDueDate,
  parsePriority,
  splitTags,
  statusValuesOf,
  validateRecords,
} from "@/features/import/rows";

const ALL_STATUS_OPEN_OR_DONE = DEFAULT_STATUS_MAP;

describe("status mapping", () => {
  it("maps common words case-insensitively and ignores extra spaces", () => {
    expect(mapStatus("Open", DEFAULT_STATUS_MAP)).toBe("open");
    expect(mapStatus("  CLOSED ", DEFAULT_STATUS_MAP)).toBe("completed");
    expect(mapStatus("In   Progress", DEFAULT_STATUS_MAP)).toBe("open");
    expect(mapStatus("completed", DEFAULT_STATUS_MAP)).toBe("completed");
    expect(mapStatus("To Do", DEFAULT_STATUS_MAP)).toBe("open");
  });

  it("treats a blank status as open", () => {
    expect(mapStatus("   ", DEFAULT_STATUS_MAP)).toBe("open");
  });

  it("returns null for a value that is not mapped", () => {
    expect(mapStatus("cancelled", DEFAULT_STATUS_MAP)).toBeNull();
  });

  it("uses the user's map instead of the defaults when it is given", () => {
    const map = normalizeStatusMap({ Cancelled: "completed" });
    expect(mapStatus("cancelled", map)).toBe("completed");
    expect(mapStatus("done", map)).toBeNull();
  });

  it("normalises keys in a user map", () => {
    expect(normalizeStatusKey("  In   PROGRESS ")).toBe("in progress");
    expect(normalizeStatusMap({ "  Shipped ": "completed" })).toEqual({ shipped: "completed" });
  });
});

describe("column roles", () => {
  it("suggests roles from common header names and ignores the rest", () => {
    expect(suggestRoles(["Task", "Due Date", "Priority", "Project", "Labels", "State", "Notes"])).toEqual([
      "title",
      "dueDate",
      "priority",
      "list",
      "tags",
      "status",
      "ignore",
    ]);
  });

  it("suggests each role once", () => {
    expect(suggestRoles(["title", "name"])).toEqual(["title", "ignore"]);
  });

  it("requires exactly one title column", () => {
    expect(checkRoles(["ignore", "ignore"], 2)).toMatch(/exactly one column to Title/);
    expect(checkRoles(["title", "title"], 2)).toMatch(/exactly one column to Title/);
  });

  it("allows at most one column per field other than Ignore", () => {
    expect(checkRoles(["title", "status", "status"], 3)).toMatch(/at most one column to Status/);
    expect(checkRoles(["title", "ignore", "ignore"], 3)).toBeNull();
  });

  it("rejects a mapping whose length does not match the file", () => {
    expect(checkRoles(["title"], 2)).toMatch(/does not match/);
  });
});

describe("field parsers", () => {
  it("accepts YYYY-MM-DD and YYYY/MM/DD and rejects impossible dates", () => {
    expect(parseDueDate("2026-12-05")).toEqual({ ok: true, value: "2026-12-05" });
    expect(parseDueDate("2026/12/05")).toEqual({ ok: true, value: "2026-12-05" });
    expect(parseDueDate("")).toEqual({ ok: true, value: null });
    expect(parseDueDate("2026-02-30")).toEqual({ ok: false });
    expect(parseDueDate("05/12/2026")).toEqual({ ok: false });
    expect(parseDueDate("2026-12-05T10:00")).toEqual({ ok: false });
  });

  it("maps priority words and defaults blank to medium", () => {
    expect(parsePriority("HIGH")).toBe("high");
    expect(parsePriority("med")).toBe("medium");
    expect(parsePriority("")).toBe("medium");
    expect(parsePriority("urgent")).toBeNull();
  });

  it("splits tags on semicolons and commas, normalises them and removes duplicates", () => {
    expect(splitTags("Bills; Home, bills ,  ,work")).toEqual(["bills", "home", "work"]);
    expect(splitTags("")).toEqual([]);
  });
});

describe("validateRecords", () => {
  const roles: ColumnRole[] = ["title", "dueDate", "priority", "list", "tags", "status"];

  it("imports valid rows and lists invalid ones with their row numbers", () => {
    const records = parseCsv(
      [
        "Title,Due,Priority,List,Tags,Status",
        "Pay rent,2026-12-01,high,Home,bills;rent,open",
        ",2026-12-01,low,,,open",
        "Bad date,2026-13-01,,,,done",
        "Bad priority,,urgent,,,open",
        "Unknown status,,,,,cancelled",
      ].join("\n"),
    ).slice(1);

    const { valid, errors } = validateRecords(records, roles, ALL_STATUS_OPEN_OR_DONE);
    expect(valid).toHaveLength(1);
    expect(valid[0]).toMatchObject({
      line: 2,
      title: "Pay rent",
      dueDate: "2026-12-01",
      priority: "high",
      list: "Home",
      tags: ["bills", "rent"],
      status: "open",
    });

    expect(errors.map((e) => e.line)).toEqual([3, 4, 5, 6]);
    expect(errors[0].reasons).toEqual(["Title is missing."]);
    expect(errors[1].reasons[0]).toMatch(/Due date "2026-13-01" is not a date/);
    expect(errors[2].reasons[0]).toMatch(/Priority "urgent" is not known/);
    expect(errors[3].reasons[0]).toMatch(/Status "cancelled" is not mapped/);
  });

  it("reports every problem in one row, not only the first", () => {
    const records = parseCsv("x,y,z\n,nope,urgent\n").slice(1);
    const { errors } = validateRecords(records, ["title", "dueDate", "priority"], DEFAULT_STATUS_MAP);
    expect(errors[0].reasons).toHaveLength(3);
  });

  it("does not echo long cell values in full", () => {
    const long = "x".repeat(300);
    const records = parseCsv(`t,d\nA,${long}\n`).slice(1);
    const { errors } = validateRecords(records, ["title", "dueDate"], DEFAULT_STATUS_MAP);
    expect(errors[0].reasons[0].length).toBeLessThan(120);
  });

  it("rejects titles over the 200 character limit and tag lists over the limits", () => {
    const records = parseCsv(`t,tags\n${"a".repeat(201)},\nok,${Array.from({ length: 21 }, (_, i) => `t${i}`).join(";")}\n`).slice(1);
    const { errors } = validateRecords(records, ["title", "tags"], DEFAULT_STATUS_MAP);
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
  });

  it("treats a short row as empty cells", () => {
    const records = parseCsv("t,d,p\nOnly title\n").slice(1);
    const { valid } = validateRecords(records, ["title", "dueDate", "priority"], DEFAULT_STATUS_MAP);
    expect(valid[0]).toMatchObject({ title: "Only title", dueDate: null, priority: "medium" });
  });

  it("requires an ID value when an ID column is mapped", () => {
    const records = parseCsv("t,id\nA,\nB,42\n").slice(1);
    const { valid, errors } = validateRecords(records, ["title", "id"], DEFAULT_STATUS_MAP);
    expect(errors.map((e) => e.line)).toEqual([2]);
    expect(valid[0].idValue).toBe("42");
  });

  it("summarises the distinct status values with counts", () => {
    const records = parseCsv("t,s\na,Open\nb,open\nc,DONE\nd,\n").slice(1);
    expect(statusValuesOf(records, ["title", "status"])).toEqual([
      { key: "open", label: "Open", count: 2 },
      { key: "", label: "(blank)", count: 1 },
      { key: "done", label: "DONE", count: 1 },
    ]);
    expect(statusValuesOf(records, ["title", "ignore"])).toEqual([]);
  });
});

describe("computeImportKey", () => {
  const base = { title: "Pay rent", dueDate: "2026-12-01", list: "Home", idValue: null };

  it("is stable for the same content", () => {
    expect(computeImportKey(base)).toBe(computeImportKey({ ...base }));
  });

  it("ignores case and extra whitespace in the title and list", () => {
    expect(computeImportKey({ ...base, title: "  pay   RENT " })).toBe(computeImportKey(base));
    expect(computeImportKey({ ...base, list: " home " })).toBe(computeImportKey(base));
  });

  it("changes when the title, due date or list changes", () => {
    expect(computeImportKey({ ...base, title: "Pay water" })).not.toBe(computeImportKey(base));
    expect(computeImportKey({ ...base, dueDate: "2026-12-02" })).not.toBe(computeImportKey(base));
    expect(computeImportKey({ ...base, list: "Work" })).not.toBe(computeImportKey(base));
  });

  it("ignores priority, status and tags, which are not part of the key", () => {
    const records = parseCsv("t,d,l,p,s\nPay rent,2026-12-01,Home,high,done\nPay rent,2026-12-01,Home,low,open\n").slice(1);
    const { valid } = validateRecords(records, ["title", "dueDate", "list", "priority", "status"], DEFAULT_STATUS_MAP);
    expect(valid[0].importKey).toBe(valid[1].importKey);
  });

  it("uses the ID column alone when one is mapped, so a renamed row still matches", () => {
    const a = computeImportKey({ title: "Old name", dueDate: null, list: null, idValue: "7" });
    const b = computeImportKey({ title: "New name", dueDate: "2026-01-01", list: "X", idValue: "7" });
    expect(a).toBe(b);
    expect(a).not.toBe(computeImportKey({ title: "Old name", dueDate: null, list: null, idValue: "8" }));
  });

  it("is a 64 character hex string", () => {
    expect(computeImportKey(base)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("decideWrite", () => {
  it("creates a task when no task has the key", () => {
    expect(decideWrite(null, "skip")).toBe("create");
    expect(decideWrite(null, "update")).toBe("create");
  });

  it("skips an existing task under the skip strategy", () => {
    expect(decideWrite({ deleted: false }, "skip")).toBe("skip");
  });

  it("updates an existing task under the update strategy", () => {
    expect(decideWrite({ deleted: false }, "update")).toBe("update");
  });

  it("never restores or changes a trashed task, under either strategy", () => {
    expect(decideWrite({ deleted: true }, "skip")).toBe("skip");
    expect(decideWrite({ deleted: true }, "update")).toBe("skip");
  });
});
