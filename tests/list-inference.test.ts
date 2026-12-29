import { describe, expect, it } from "vitest";
import {
  LIST_CONFIDENCE_ONE_WORD,
  LIST_CONFIDENCE_SEVERAL_WORDS,
  inferListName,
  suggestList,
} from "@/features/tasks/list-inference";

describe("inferListName", () => {
  it("puts a grocery shopping title in Groceries", () => {
    expect(inferListName("Buy groceries, fruits, and vegetables")).toBe("Groceries");
    expect(inferListName("Milk and eggs")).toBe("Groceries");
  });

  it("matches whole words only, so 'emails' fits Work but 'scrubbing' is not Home", () => {
    expect(inferListName("Reply to emails")).toBe("Work");
    expect(inferListName("Scrubbing the floor")).toBeNull();
  });

  it("is case-insensitive and ignores punctuation", () => {
    expect(inferListName("PAY the ELECTRICITY bill!")).toBe("Bills");
  });

  it("returns null when nothing matches, so the task stays in Inbox", () => {
    expect(inferListName("Think about next summer")).toBeNull();
    expect(inferListName("")).toBeNull();
  });

  it("chooses the list with the most matching words", () => {
    expect(inferListName("Clean the kitchen and bathroom and laundry")).toBe("Home");
  });

  it("breaks a tie with the list listed first", () => {
    // One Groceries word and one Bills word: Groceries is listed first.
    expect(inferListName("milk bill")).toBe("Groceries");
  });
});

describe("suggestList (confidence and reason, #153)", () => {
  it("gives 0.5 confidence for one matched word, with the reason naming it", () => {
    expect(suggestList("Buy milk")).toEqual({
      value: "Groceries",
      confidence: LIST_CONFIDENCE_ONE_WORD,
      reason: 'Groceries, because the title mentions "milk".',
    });
  });

  it("gives 0.7 confidence for two or more matched words, naming each", () => {
    const s = suggestList("Milk and eggs");
    expect(s?.confidence).toBe(LIST_CONFIDENCE_SEVERAL_WORDS);
    expect(s?.reason).toBe('Groceries, because the title mentions "milk" and "eggs".');
  });

  it("returns null when nothing matches", () => {
    expect(suggestList("Think about next summer")).toBeNull();
  });

  it("agrees with inferListName on the list", () => {
    for (const title of ["Buy groceries, fruits, and vegetables", "Pay the electricity bill", "Reply to emails"]) {
      expect(suggestList(title)?.value ?? null).toBe(inferListName(title));
    }
  });
});
