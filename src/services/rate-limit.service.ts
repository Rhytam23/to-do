import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { decideAttempt, type WindowRule } from "@/features/rate-limit/window";

export interface RateLimitCheck extends WindowRule {
  /** Stable key, for example "login:email:name@example.com" or "login:ip:203.0.113.7". */
  key: string;
}

/**
 * Counts an attempt against one key and returns whether it is allowed. The read and the write run in one
 * transaction. Two requests at the same moment can both read the same count, so the limit is approximate
 * by at most the number of simultaneous requests.
 */
export async function consumeAttempt(check: RateLimitCheck, now: Date = new Date()): Promise<{ allowed: boolean; retryAfterMs: number }> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.rateLimit.findUnique({ where: { key: check.key }, select: { count: true, windowStart: true } });
    const decision = decideAttempt(
      row ? { count: row.count, windowStart: row.windowStart.getTime() } : null,
      now.getTime(),
      check,
    );
    const data = { count: decision.state.count, windowStart: new Date(decision.state.windowStart) };
    await tx.rateLimit.upsert({ where: { key: check.key }, create: { key: check.key, ...data }, update: data });
    return { allowed: decision.allowed, retryAfterMs: decision.retryAfterMs };
  });
}

/**
 * Checks every rule and throws a 429 when any of them is over its limit. Every rule is counted, so one
 * attempt is recorded against the email and the address together.
 */
export async function enforceRateLimit(checks: RateLimitCheck[], now: Date = new Date()): Promise<void> {
  let blockedMs = 0;
  for (const check of checks) {
    const result = await consumeAttempt(check, now);
    if (!result.allowed) blockedMs = Math.max(blockedMs, result.retryAfterMs);
  }
  if (blockedMs > 0) {
    const minutes = Math.max(1, Math.ceil(blockedMs / 60_000));
    throw errors.tooMany(`Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }
}
