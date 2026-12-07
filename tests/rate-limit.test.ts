import { describe, expect, it } from "vitest";
import { decideAttempt } from "@/features/rate-limit/window";

const rule = { limit: 3, windowMs: 1000 };

describe("decideAttempt", () => {
  it("starts a window on the first attempt", () => {
    const d = decideAttempt(null, 5000, rule);
    expect(d).toEqual({ allowed: true, state: { count: 1, windowStart: 5000 }, retryAfterMs: 0 });
  });

  it("allows up to the limit, then denies", () => {
    let state = null as null | { count: number; windowStart: number };
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const d = decideAttempt(state, 100 + i, rule);
      results.push(d.allowed);
      state = d.state;
    }
    expect(results).toEqual([true, true, true, false]);
  });

  it("does not count denied attempts, so the window cannot be pushed forward", () => {
    const full = { count: 3, windowStart: 0 };
    const d1 = decideAttempt(full, 500, rule);
    const d2 = decideAttempt(d1.state, 900, rule);
    expect(d1.allowed).toBe(false);
    expect(d2.state).toEqual(full);
    expect(d2.retryAfterMs).toBe(100);
  });

  it("resets the count when the window has ended", () => {
    const d = decideAttempt({ count: 3, windowStart: 0 }, 1000, rule);
    expect(d).toEqual({ allowed: true, state: { count: 1, windowStart: 1000 }, retryAfterMs: 0 });
  });

  it("reports the time until the window resets", () => {
    const d = decideAttempt({ count: 3, windowStart: 2000 }, 2400, rule);
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(600);
  });
});
