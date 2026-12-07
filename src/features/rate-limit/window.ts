/**
 * Fixed-window attempt counting, as pure functions. The database layer (src/services/rate-limit.service.ts)
 * stores the state; this file decides what a request does with it.
 */

export interface WindowState {
  /** Attempts counted in the current window. */
  count: number;
  /** Start of the current window, in milliseconds since the epoch. */
  windowStart: number;
}

export interface WindowRule {
  /** Attempts allowed per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export interface WindowDecision {
  allowed: boolean;
  /** State to store after this attempt. A denied attempt is not counted. */
  state: WindowState;
  /** Milliseconds until the window resets. Zero when allowed. */
  retryAfterMs: number;
}

/**
 * Counts one attempt. Starts a new window when there is no state or the old window has ended. A denied
 * attempt leaves the count at the limit, so repeated attempts cannot push the window forward.
 */
export function decideAttempt(stored: WindowState | null, now: number, rule: WindowRule): WindowDecision {
  const current =
    stored && now - stored.windowStart < rule.windowMs ? stored : { count: 0, windowStart: now };

  if (current.count >= rule.limit) {
    return {
      allowed: false,
      state: current,
      retryAfterMs: Math.max(0, current.windowStart + rule.windowMs - now),
    };
  }
  return {
    allowed: true,
    state: { count: current.count + 1, windowStart: current.windowStart },
    retryAfterMs: 0,
  };
}
