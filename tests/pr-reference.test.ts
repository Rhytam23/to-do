import { describe, expect, it } from "vitest";
import { checkPullRequest, parseClosingReferences } from "../scripts/pr-reference.mjs";

describe("parseClosingReferences", () => {
  it("accepts Closes, Fixes and Resolves in any case", () => {
    expect(parseClosingReferences("Closes #42")).toEqual([42]);
    expect(parseClosingReferences("fixes #43")).toEqual([43]);
    expect(parseClosingReferences("RESOLVES #44")).toEqual([44]);
    expect(parseClosingReferences("Closed #45")).toEqual([45]);
  });

  it("finds several references once each", () => {
    expect(parseClosingReferences("Closes #3\nFixes #1\nCloses #3")).toEqual([1, 3]);
  });

  it("does not count a plain issue URL or a placeholder", () => {
    expect(parseClosingReferences("https://github.com/o/r/issues/42")).toEqual([]);
    expect(parseClosingReferences("Closes #NUMBER")).toEqual([]);
    expect(parseClosingReferences("See #42")).toEqual([]);
  });

  it("handles an empty body", () => {
    expect(parseClosingReferences(null)).toEqual([]);
    expect(parseClosingReferences("")).toEqual([]);
  });
});

describe("checkPullRequest", () => {
  const exists = async () => ({ exists: true, isPullRequest: false });

  it("passes for a valid reference to main", async () => {
    expect(await checkPullRequest({ body: "Closes #7", base: "main", lookupIssue: exists })).toEqual([]);
  });

  it("fails when there is no closing reference", async () => {
    const problems = await checkPullRequest({ body: "Work on things", base: "main", lookupIssue: exists });
    expect(problems.length).toBe(1);
  });

  it("fails when the base is not main", async () => {
    const problems = await checkPullRequest({ body: "Closes #7", base: "feature/x", lookupIssue: exists });
    expect(problems.some((p: string) => p.includes("must target"))).toBe(true);
  });

  it("fails when the issue does not exist or is a pull request", async () => {
    const missing = await checkPullRequest({
      body: "Closes #9",
      base: "main",
      lookupIssue: async () => ({ exists: false, isPullRequest: false }),
    });
    expect(missing[0]).toContain("does not exist");
    const pr = await checkPullRequest({
      body: "Closes #9",
      base: "main",
      lookupIssue: async () => ({ exists: true, isPullRequest: true }),
    });
    expect(pr[0]).toContain("is a pull request");
  });
});
