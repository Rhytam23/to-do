import { describe, expect, it, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { consumeAttempt } from "@/services/rate-limit.service";

/*
 * Runs only against a real PostgreSQL database, because the race being tested is in the database.
 * Set RATE_LIMIT_TEST_DB=1 and point DATABASE_URL at a throwaway database (never production).
 * Without it the suite is skipped, and the atomic SQL is not exercised.
 */
const enabled = process.env.RATE_LIMIT_TEST_DB === "1";

describe.skipIf(!enabled)("consumeAttempt under concurrency", () => {
  const key = `test:concurrent:${Date.now()}:${Math.random()}`;

  afterAll(async () => {
    await prisma.rateLimit.deleteMany({ where: { key } });
    await prisma.$disconnect();
  });

  it("allows exactly the limit when many requests arrive at the same moment", async () => {
    const now = new Date();
    const check = { key, limit: 5, windowMs: 15 * 60_000 };
    const results = await Promise.all(Array.from({ length: 25 }, () => consumeAttempt(check, now)));
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
    expect(results.filter((r) => !r.allowed)).toHaveLength(20);
  });

  it("does not count denied attempts, so a later window starts fresh", async () => {
    const start = new Date(Date.now() + 60 * 60_000);
    const check = { key: `${key}:window`, limit: 2, windowMs: 1_000 };
    await consumeAttempt(check, start);
    await consumeAttempt(check, start);
    expect((await consumeAttempt(check, start)).allowed).toBe(false);
    const later = new Date(start.getTime() + 1_000);
    expect((await consumeAttempt(check, later)).allowed).toBe(true);
    await prisma.rateLimit.deleteMany({ where: { key: check.key } });
  });
});
