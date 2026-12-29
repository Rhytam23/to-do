import { describe, expect, it } from "vitest";
import { quickAddSuggestions, resolvedChoices } from "@/features/quick-add/suggestions";

const dayStart = new Date(2026, 11, 8);
const now = new Date(2026, 11, 8, 10, 0);

describe("quickAddSuggestions", () => {
  it("suggests a list and a priority, each with its reason", () => {
    const s = quickAddSuggestions(
      { title: "Buy milk", dueAt: new Date(2026, 11, 9, 12, 0), dueHasTime: true, priority: null },
      { listChosen: false, now, dayStart },
    );
    expect(s.list).toEqual({ name: "Groceries", reason: 'Groceries, because the title mentions "milk".' });
    expect(s.priority).toEqual({ value: "high", reason: "High, because it's due tomorrow." });
  });

  it("does not suggest a list when the user chose one", () => {
    const s = quickAddSuggestions(
      { title: "Buy milk", dueAt: null, dueHasTime: false, priority: null },
      { listChosen: true, now, dayStart },
    );
    expect(s.list).toBeUndefined();
  });

  it("does not suggest a priority when one was typed, or when there is no due date", () => {
    const typed = quickAddSuggestions(
      { title: "Pay bill", dueAt: new Date(2026, 11, 9), dueHasTime: false, priority: "low" },
      { listChosen: false, now, dayStart },
    );
    expect(typed.priority).toBeUndefined();
    const noDue = quickAddSuggestions(
      { title: "Pay bill", dueAt: null, dueHasTime: false, priority: null },
      { listChosen: false, now, dayStart },
    );
    expect(noDue.priority).toBeUndefined();
  });

  it("never returns a confidence value to the UI", () => {
    const s = quickAddSuggestions(
      { title: "Buy milk", dueAt: new Date(2026, 11, 9), dueHasTime: false, priority: null },
      { listChosen: false, now, dayStart },
    );
    expect(JSON.stringify(s)).not.toMatch(/confidence/);
  });
});

describe("resolvedChoices (accept and dismiss)", () => {
  const suggestions = {
    list: { name: "Groceries", reason: "x" },
    priority: { value: "high" as const, reason: "y" },
  };

  it("sends the suggested values when nothing was touched", () => {
    expect(resolvedChoices(null, suggestions, {})).toEqual({ priority: "high" });
  });

  it("sends the suggested values when the user accepted them", () => {
    expect(resolvedChoices(null, suggestions, { list: "accepted", priority: "accepted" })).toEqual({ priority: "high" });
  });

  it("sends Inbox and medium when both suggestions are dismissed", () => {
    expect(resolvedChoices(null, suggestions, { list: "dismissed", priority: "dismissed" })).toEqual({
      projectId: null,
      priority: "medium",
    });
  });

  it("never overrides a priority the user typed", () => {
    expect(resolvedChoices("low", suggestions, { priority: "dismissed" })).toEqual({ priority: "low" });
  });

  it("sends nothing about the list when there was no list suggestion", () => {
    expect(resolvedChoices(null, { priority: suggestions.priority }, { list: "dismissed" })).toEqual({ priority: "high" });
  });
});
