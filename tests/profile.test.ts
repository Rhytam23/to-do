import { describe, expect, it } from "vitest";
import { initialsFor } from "@/components/layout/initials";
import { isGoogleAvatarUrl } from "@/types/user";
import { profileFromUserInfo } from "@/lib/google";

describe("initialsFor", () => {
  it("uses the first and last word of a full name", () => {
    expect(initialsFor("Ada Lovelace", "ada@example.com")).toBe("AL");
    expect(initialsFor("  Ada   Byron Lovelace ", "ada@example.com")).toBe("AL");
  });

  it("uses one letter for a single-word name", () => {
    expect(initialsFor("madonna", "m@example.com")).toBe("M");
  });

  it("falls back to the email when there is no name", () => {
    expect(initialsFor(null, "jo@example.com")).toBe("J");
    expect(initialsFor("   ", "zed@example.com")).toBe("Z");
  });

  it("returns ? when there is nothing to show", () => {
    expect(initialsFor(null, "")).toBe("?");
  });

  it("does not split accented letters", () => {
    expect(initialsFor("Éva Kovács", "eva@example.com")).toBe("ÉK");
  });
});

describe("isGoogleAvatarUrl", () => {
  it("accepts https URLs on the Google profile-image host", () => {
    expect(isGoogleAvatarUrl("https://lh3.googleusercontent.com/a/abc=s96-c")).toBe(true);
  });

  it("rejects other hosts, other lh subdomains and plain http", () => {
    expect(isGoogleAvatarUrl("https://lh4.googleusercontent.com/a/abc")).toBe(false);
    expect(isGoogleAvatarUrl("https://example.com/a.png")).toBe(false);
    expect(isGoogleAvatarUrl("http://lh3.googleusercontent.com/a/abc")).toBe(false);
  });

  it("rejects empty, null and malformed values", () => {
    expect(isGoogleAvatarUrl(null)).toBe(false);
    expect(isGoogleAvatarUrl(undefined)).toBe(false);
    expect(isGoogleAvatarUrl("")).toBe(false);
    expect(isGoogleAvatarUrl("not a url")).toBe(false);
    expect(isGoogleAvatarUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("profileFromUserInfo", () => {
  it("maps a full Google profile and lower-cases the email", () => {
    expect(
      profileFromUserInfo({
        sub: "123",
        email: "Ada@Example.com",
        email_verified: true,
        name: "  Ada Lovelace ",
        picture: "https://lh3.googleusercontent.com/a/abc",
      }),
    ).toEqual({
      sub: "123",
      email: "ada@example.com",
      emailVerified: true,
      name: "Ada Lovelace",
      avatarUrl: "https://lh3.googleusercontent.com/a/abc",
    });
  });

  it("uses null for a missing name, picture or verification flag", () => {
    expect(profileFromUserInfo({ sub: "9", email: "x@example.com" })).toEqual({
      sub: "9",
      email: "x@example.com",
      emailVerified: false,
      name: null,
      avatarUrl: null,
    });
  });

  it("drops a picture that is not https", () => {
    const p = profileFromUserInfo({ sub: "9", email: "x@example.com", picture: "http://example.com/p.png" });
    expect(p.avatarUrl).toBeNull();
  });

  it("treats a blank name as no name", () => {
    expect(profileFromUserInfo({ sub: "9", email: "x@example.com", name: "   " }).name).toBeNull();
  });

  it("throws when Google returns no email", () => {
    expect(() => profileFromUserInfo({ sub: "9" })).toThrow("no email");
  });
});
