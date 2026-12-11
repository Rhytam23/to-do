import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { decideAttempt, type WindowRule } from "@/features/rate-limit/window";

export interface RateLimitCheck extends WindowRule {
  /** Stable key, for example "login:email:name@example.com" or "login:ip:203.0.113.7". */
  key: string;
}

/**
 * Counts an attempt against one key and returns whether it is allowed.
 *
 * The decision is made in one SQL statement. An insert that conflicts with an existing key takes the
 * row lock and re-checks the WHERE clause against the locked row, so two simultaneous requests cannot
 * both read "count < limit" and both be allowed. A denied attempt matches no row and is not counted.
 * The window rules are the same as `decideAttempt` in src/features/rate-limit/window.ts: a window
 * has ended when its start is at or before `now - windowMs`.
 */
export async function consumeAttempt(check: RateLimitCheck, now: Date = new Date()): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const cutoff = new Date(now.getTime() - check.windowMs);
  const allowedRows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "windowStart")
    VALUES (${check.key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."windowStart" <= ${cutoff} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" <= ${cutoff} THEN ${now} ELSE "RateLimit"."windowStart" END
    WHERE "RateLimit"."windowStart" <= ${cutoff} OR "RateLimit"."count" < ${check.limit}
    RETURNING "count"
  `;
  if (allowedRows.length === 1) return { allowed: true, retryAfterMs: 0 };

  // Denied: nothing was written. Read the current window only to report how long to wait.
  const row = await prisma.rateLimit.findUnique({ where: { key: check.key }, select: { count: true, windowStart: true } });
  const decision = decideAttempt(
    row ? { count: row.count, windowStart: row.windowStart.getTime() } : null,
    now.getTime(),
    check,
  );
  return { allowed: decision.allowed, retryAfterMs: decision.retryAfterMs };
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
