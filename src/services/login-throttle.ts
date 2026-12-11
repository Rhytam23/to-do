import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { blockedRetryAfterMs, type LoginThrottleRule } from "@/features/rate-limit/login-throttle";
import { consumeAttempt } from "@/services/rate-limit.service";

/**
 * Read-only check of the login throttle windows. Throws the same 429 as enforceRateLimit when any rule
 * is already over its limit. It does NOT count an attempt.
 */
export async function assertLoginNotThrottled(rules: LoginThrottleRule[], now: Date = new Date()): Promise<void> {
  const windows = await Promise.all(
    rules.map(async (rule) => {
      const row = await prisma.rateLimit.findUnique({
        where: { key: rule.key },
        select: { count: true, windowStart: true },
      });
      return {
        rule,
        stored: row ? { count: row.count, windowStart: row.windowStart.getTime() } : null,
      };
    }),
  );

  const blockedMs = blockedRetryAfterMs(windows, now.getTime());
  if (blockedMs > 0) {
    const minutes = Math.max(1, Math.ceil(blockedMs / 60_000));
    throw errors.tooMany(`Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }
}

/** Records one failed login attempt against every rule. */
export async function recordFailedLogin(rules: LoginThrottleRule[], now: Date = new Date()): Promise<void> {
  for (const rule of rules) {
    await consumeAttempt(rule, now);
  }
}
