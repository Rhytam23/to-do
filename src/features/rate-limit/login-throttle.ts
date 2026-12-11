import { decideAttempt, type WindowRule, type WindowState } from "@/features/rate-limit/window";

export interface LoginThrottleRule extends WindowRule {
  key: string;
}

export interface StoredWindow {
  rule: LoginThrottleRule;
  stored: WindowState | null;
}

const MINUTE = 60_000;

/** The login limits: a strict email+IP limit and a broader per-IP limit. Both count only failed attempts. */
export function loginThrottleRules(email: string, ip: string, windowMs = 15 * MINUTE): LoginThrottleRule[] {
  return [
    { key: `login:email-ip:${email}:${ip}`, limit: 5, windowMs },
    { key: `login:ip:${ip}`, limit: 30, windowMs },
  ];
}

/**
 * Returns how long the caller must wait before another attempt is allowed, or 0 when all rules allow it.
 * Read-only: it does not change any stored state.
 */
export function blockedRetryAfterMs(windows: StoredWindow[], now: number): number {
  let blockedMs = 0;
  for (const { rule, stored } of windows) {
    const decision = decideAttempt(stored, now, rule);
    if (!decision.allowed) blockedMs = Math.max(blockedMs, decision.retryAfterMs);
  }
  return blockedMs;
}
