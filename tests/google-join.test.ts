import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as begin } from "@/app/api/auth/google/route";
import { GET as finish } from "@/app/api/auth/google/callback/route";
import { googleOwnsMailbox, profileFromUserInfo } from "@/lib/google";
import { joinInput, linkAction } from "@/features/teams/join";

const mocks = vi.hoisted(() => ({
  cookie: vi.fn(), remove: vi.fn(), auth: vi.fn(), session: vi.fn(), profile: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookie, delete: mocks.remove }) }));
vi.mock("@/services/auth.service", () => ({ signInWithGoogle: mocks.auth }));
vi.mock("@/lib/session", () => ({ createSession: mocks.session }));
vi.mock("@/lib/google", async (original) => ({
  ...await original<typeof import("@/lib/google")>(), fetchGoogleProfile: mocks.profile,
}));

const base = "https://app.example.test";
describe("Google return from team links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("APP_URL", base);
    vi.stubEnv("GOOGLE_CLIENT_ID", "test");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test");
  });

  it.each([["/join", "/join"], ["//outside.example", "/teams"], ["/join?secret=1", "/teams"]])(
    "allows only the fixed join return path for %s", async (next, expected) => {
      const start = await begin(new Request(base + "/api/auth/google?next=" + encodeURIComponent(next)));
      const target = new URL(start.headers.get("location")!);
      const state = target.searchParams.get("state")!;
      expect(start.cookies.get("oauth_state")?.value).toBe(state);
      expect(target.searchParams.get("redirect_uri")).toBe(base + "/api/auth/google/callback");
      mocks.cookie.mockReturnValue({ value: state });
      mocks.auth.mockResolvedValue({ id: "guest" });
      const result = await finish(new Request(base + "/api/auth/google/callback?code=test&state=" + state));
      expect(mocks.session).toHaveBeenCalledWith("guest");
      expect(mocks.remove).toHaveBeenCalledWith("oauth_state");
      expect(result.headers.get("location")).toBe(base + expected);
    },
  );

  it("rejects mismatched state before exchanging the code", async () => {
    mocks.cookie.mockReturnValue({ value: "join.original" });
    const res = await finish(new Request(base + "/api/auth/google/callback?code=test&state=wrong"));
    expect(res.headers.get("location")).toBe(base + "/login?error=google_state&next=/join");
    expect(mocks.profile).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
  });
});

describe("join identity and validation", () => {
  it.each([
    ["user@gmail.com", true, undefined, true],
    ["user@gmail.com", false, undefined, false],
    ["user@work.example", true, "work.example", true],
    ["user@work.example", true, undefined, false],
    ["user@work.example", false, "work.example", false],
  ] as const)("checks Google's authority over %s (%s, %s)", (email, email_verified, hd, expected) => {
    const profile = profileFromUserInfo({ sub: "test", email, email_verified, hd });
    expect(googleOwnsMailbox(profile)).toBe(expected);
  });

  it("rejects malformed tokens and unscoped actions", () => {
    expect(joinInput.safeParse({ token: "bad", action: "request" }).success).toBe(false);
    expect(linkAction.safeParse({ action: "approve" }).success).toBe(false);
    expect(linkAction.safeParse({ action: "revoke" }).success).toBe(false);
  });
});
