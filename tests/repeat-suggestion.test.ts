import { describe, expect, it } from "vitest";
import { dueDayForGap, normalizeTitle, repeatMessage, summarizeRepeats, type PastEntry } from "@/features/tasks/repeat";

// Local-time fixtures so the tests hold in any timezone.
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const NOW = local(2026, 12, 8, 12, 0);

function entry(overrides: Partial<PastEntry> & { createdAt: Date }): PastEntry {
  return { title: "Clean bathrooms", completedAt: null, priority: "medium", dueAt: null, ...overrides };
}

describe("normalizeTitle", () => {
  it("trims and lower-cases, so matching is case-insensitive", () => {
    expect(normalizeTitle("  Clean Bathrooms  ")).toBe("clean bathrooms");
  });
});

describe("summarizeRepeats matching", () => {
  it("returns null when no title matches", () => {
    expect(summarizeRepeats("Buy milk", [entry({ createdAt: local(2026, 12, 1) })], NOW)).toBeNull();
  });

  it("matches ignoring case and surrounding spaces, but not other words", () => {
    const entries = [
      entry({ title: "clean bathrooms", createdAt: local(2026, 12, 1) }),
      entry({ title: "Clean bathrooms weekly", createdAt: local(2026, 12, 2) }),
    ];
    const s = summarizeRepeats("  CLEAN BATHROOMS ", entries, NOW);
    expect(s?.count).toBe(1);
  });

  it("returns null for an empty title", () => {
    expect(summarizeRepeats("   ", [entry({ createdAt: local(2026, 12, 1) })], NOW)).toBeNull();
  });

  it("counts open and completed entries", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 1), completedAt: local(2026, 11, 2) }),
      entry({ createdAt: local(2026, 12, 1) }),
    ];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.count).toBe(2);
  });
});

describe("summarizeRepeats last done", () => {
  it("uses the most recent completion and counts whole days since it", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 1), completedAt: local(2026, 11, 20, 9) }),
      entry({ createdAt: local(2026, 11, 25), completedAt: local(2026, 11, 28, 18) }),
      entry({ createdAt: local(2026, 12, 1) }), // open
    ];
    const s = summarizeRepeats("Clean bathrooms", entries, NOW);
    expect(s?.lastDoneAt).toEqual(local(2026, 11, 28, 18));
    // 28 Nov 18:00 to 8 Dec 12:00 is 9 days and 18 hours, so 9 whole days.
    expect(s?.lastDoneDaysAgo).toBe(9);
  });

  it("reports never done when nothing matching was completed", () => {
    const s = summarizeRepeats("Clean bathrooms", [entry({ createdAt: local(2026, 12, 1) })], NOW);
    expect(s?.lastDoneAt).toBeNull();
    expect(s?.lastDoneDaysAgo).toBeNull();
  });
});

describe("summarizeRepeats pre-filled values", () => {
  it("uses the most common priority", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 1), priority: "low" }),
      entry({ createdAt: local(2026, 11, 8), priority: "high" }),
      entry({ createdAt: local(2026, 11, 15), priority: "high" }),
    ];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.priority).toBe("high");
  });

  it("breaks a priority tie with the most recent entry", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 1), priority: "low" }),
      entry({ createdAt: local(2026, 11, 8), priority: "high" }),
    ];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.priority).toBe("high");
  });

  it("takes the median deadline gap in days from entry to due date", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 1), dueAt: local(2026, 11, 4) }), // 3 days
      entry({ createdAt: local(2026, 11, 8), dueAt: local(2026, 11, 15) }), // 7 days
      entry({ createdAt: local(2026, 11, 15), dueAt: local(2026, 11, 18) }), // 3 days
    ];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.deadlineGapDays).toBe(3);
  });

  it("averages the two middle gaps when the count is even", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 1), dueAt: local(2026, 11, 3) }), // 2
      entry({ createdAt: local(2026, 11, 8), dueAt: local(2026, 11, 16) }), // 8
    ];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.deadlineGapDays).toBe(5);
  });

  it("does not pre-fill a deadline when no past entry had a due date", () => {
    const entries = [entry({ createdAt: local(2026, 11, 1) })];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.deadlineGapDays).toBeNull();
  });

  it("ignores entries due before they were entered", () => {
    const entries = [
      entry({ createdAt: local(2026, 11, 10), dueAt: local(2026, 11, 1) }),
      entry({ createdAt: local(2026, 11, 1), dueAt: local(2026, 11, 6) }),
    ];
    expect(summarizeRepeats("Clean bathrooms", entries, NOW)?.deadlineGapDays).toBe(5);
  });
});

describe("repeatMessage", () => {
  it("shows the count and the days since the last completion", () => {
    const s = summarizeRepeats(
      "Clean bathrooms",
      [entry({ createdAt: local(2026, 11, 1), completedAt: local(2026, 12, 1) }), entry({ createdAt: local(2026, 12, 2) })],
      NOW,
    );
    expect(repeatMessage(s!)).toBe("You've added this 2 times. Last done 7 days ago.");
  });

  it("uses singular and today wording, and never-done wording", () => {
    const one = summarizeRepeats("Clean bathrooms", [entry({ createdAt: local(2026, 12, 1) })], NOW)!;
    expect(repeatMessage(one)).toBe("You've added this 1 time. Not done yet.");
    const today = summarizeRepeats("Clean bathrooms", [entry({ createdAt: local(2026, 12, 1), completedAt: local(2026, 12, 8, 6) })], NOW)!;
    expect(repeatMessage(today)).toBe("You've added this 1 time. Last done today.");
    const yesterday = summarizeRepeats("Clean bathrooms", [entry({ createdAt: local(2026, 12, 1), completedAt: local(2026, 12, 7) })], NOW)!;
    expect(repeatMessage(yesterday)).toBe("You've added this 1 time. Last done 1 day ago.");
  });
});

describe("dueDayForGap", () => {
  it("adds the gap to today, as a local day", () => {
    expect(dueDayForGap(3, NOW)).toBe("2026-12-11");
    expect(dueDayForGap(0, NOW)).toBe("2026-12-08");
  });

  it("rolls over month and year boundaries", () => {
    expect(dueDayForGap(30, NOW)).toBe("2027-01-07");
  });

  it("returns null when there is no gap", () => {
    expect(dueDayForGap(null, NOW)).toBeNull();
  });
});
