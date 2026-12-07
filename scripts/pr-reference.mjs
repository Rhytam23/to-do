/**
 * Finds GitHub closing references in a pull request body and checks them.
 * Used by .github/workflows/pr-checks.yml. It never closes anything itself: GitHub closes the
 * issue when the PR merges into the default branch.
 */

const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)\b/gi;

/** Returns the unique issue numbers referenced with a closing keyword. A plain URL does not count. */
export function parseClosingReferences(body) {
  const numbers = new Set();
  for (const match of String(body ?? "").matchAll(CLOSING)) {
    numbers.add(Number(match[1]));
  }
  return [...numbers].sort((a, b) => a - b);
}

/**
 * Checks a PR. `lookupIssue(n)` resolves to `{ exists, isPullRequest }`. Returns a list of problems;
 * an empty list means the PR passes.
 */
export async function checkPullRequest({ body, base, defaultBranch = "main", lookupIssue }) {
  const problems = [];
  if (base !== defaultBranch) {
    problems.push(`The PR targets "${base}". It must target "${defaultBranch}".`);
  }
  const refs = parseClosingReferences(body);
  if (refs.length === 0) {
    problems.push("No closing reference found. Add a line such as `Closes #123` (Closes, Fixes or Resolves).");
    return problems;
  }
  for (const n of refs) {
    const issue = await lookupIssue(n);
    if (!issue.exists) problems.push(`Issue #${n} does not exist in this repository.`);
    else if (issue.isPullRequest) problems.push(`#${n} is a pull request, not an issue.`);
  }
  return problems;
}

/** Entry point for the workflow: reads the PR from the environment and fails the job on problems. */
async function main() {
  const repo = process.env.REPO;
  const token = process.env.GH_TOKEN;
  const body = process.env.PR_BODY ?? "";
  const base = process.env.PR_BASE ?? "";
  if (!repo || !token) {
    console.error("REPO and GH_TOKEN must be set.");
    process.exit(2);
  }
  const lookupIssue = async (n) => {
    const res = await fetch(`https://api.github.com/repos/${repo}/issues/${n}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
    if (res.status === 404) return { exists: false, isPullRequest: false };
    if (!res.ok) throw new Error(`GitHub API returned ${res.status} for issue #${n}.`);
    const data = await res.json();
    return { exists: true, isPullRequest: Boolean(data.pull_request) };
  };
  const problems = await checkPullRequest({ body, base, lookupIssue });
  if (problems.length > 0) {
    for (const p of problems) console.error(`::error::${p}`);
    process.exit(1);
  }
  console.log(`OK: closing references ${parseClosingReferences(body).map((n) => `#${n}`).join(", ")}.`);
}

// Run only when executed directly (node scripts/pr-reference.mjs), not when imported by the tests.
if (process.argv[1]?.endsWith("pr-reference.mjs")) {
  main().catch((err) => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
}
