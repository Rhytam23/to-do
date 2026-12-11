import { describe, expect, it } from "vitest";
import { decideAttempt } from "@/features/rate-limit/window";
import { blockedRetryAfterMs, loginThrottleRules } from "@/features/rate-limit/login-throttle";

const MINUTE = 60_000;
const NOW = 1_000_000;

describe("loginThrottleRules", () => {
  it("keys the strict limit on email plus IP and keeps a broader per-IP limit", () => {
    const rules = loginThrottleRules("user@example.com", "203.0.113.7");
    expect(rules).toEqual([
      { key: "login:email-ip:user@example.com:203.0.113.7", limit: 5, windowMs: 15 * MINUTE },
      { key: "login:ip:203.0.113.7", limit: 30, windowMs: 15 * MINUTE },
    ]);
  });
});

describe("blockedRetryAfterMs (read-only throttle check)", () => {
  it("a correct password never counts: read-only checks do not create or advance a window", () => {
    const rules = loginThrottleRules("user@example.com", "203.0.113.7");
    const windows = rules.map((rule) => ({ rule, stored: null }));
    // Simulate many successful logins: each time we only check, never record.
    for (let i = 0; i < 10; i++) {
      expect(blockedRetryAfterMs(windows, NOW + i)).toBe(0);
    }
  });

  it("does not block the same email from a different IP (email+IP key is per source)", () => {
    const attackerIp = "198.51.100.66";
    const victimIp = "203.0.113.7";
    const email = "victim@example.com";
    const attackerRules = loginThrottleRules(email, attackerIp);

    // Simulate 5 failed attempts recorded against the attacker's email+IP window.
    let attackerEmailIpState: { count: number; windowStart: number } | null = null;
    for (let i = 0; i < 5; i++) {
      attackerEmailIpState = decideAttempt(attackerEmailIpState, NOW + i, attackerRules[0]).state;
    }

    // The victim signs in from their own IP: their email+IP window is empty, so they are not blocked.
    const victimRules = loginThrottleRules(email, victimIp);
    const victimWindows = [
      { rule: victimRules[0], stored: null }, // same email, different IP -> different key, no state
      { rule: victimRules[1], stored: null }, // victim IP has no failures
    ];
    expect(blockedRetryAfterMs(victimWindows, NOW + 10)).toBe(0);

    // Sanity: the attacker's own email+IP window IS blocked.
    const attackerWindows = [
      { rule: attackerRules[0], stored: attackerEmailIpState },
      { rule: attackerRules[1], stored: null },
    ];
    expect(blockedRetryAfterMs(attackerWindows, NOW + 10)).toBeGreaterThan(0);
  });

  it("blocks once failed attempts reach the strict limit", () => {
    const rules = loginThrottleRules("user@example.com", "203.0.113.7");
    let emailIpState: { count: number; windowStart: number } | null = null;
    let ipState: { count: number; windowStart: number } | null = null;

    // Record 4 failures: still allowed.
    for (let i = 0; i < 4; i++) {
      emailIpState = decideAttempt(emailIpState, NOW + i, rules[0]).state;
      ipState = decideAttempt(ipState, NOW + i, rules[1]).state;
    }
    expect(
      blockedRetryAfterMs(
        [
          { rule: rules[0], stored: emailIpState },
          { rule: rules[1], stored: ipState },
        ],
        NOW + 4,
      ),
    ).toBe(0);

    // 5th failure reaches the limit of 5.
    emailIpState = decideAttempt(emailIpState, NOW + 4, rules[0]).state;
    ipState = decideAttempt(ipState, NOW + 4, rules[1]).state;
    const retryAfter = blockedRetryAfterMs(
      [
        { rule: rules[0], stored: emailIpState },
        { rule: rules[1], stored: ipState },
      ],
      NOW + 5,
    );
    expect(retryAfter).toBeGreaterThan(0);
  });

  it("blocks when only the broader per-IP limit is exhausted", () => {
    const rules = loginThrottleRules("user@example.com", "203.0.113.7");
    const ipOnly = { count: 30, windowStart: NOW };
    expect(
      blockedRetryAfterMs(
        [
          { rule: rules[0], stored: { count: 1, windowStart: NOW } },
          { rule: rules[1], stored: ipOnly },
        ],
        NOW + 1,
      ),
    ).toBeGreaterThan(0);
  });
});
