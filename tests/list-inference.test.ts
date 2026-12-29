import { describe, expect, it } from "vitest";
import { inferListName } from "@/features/tasks/list-inference";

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
