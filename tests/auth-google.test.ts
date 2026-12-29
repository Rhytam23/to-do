import { beforeEach, describe, expect, it, vi } from "vitest";

// Mocked Prisma: checks the Google sign-in decision (issue #82). No database is used.
const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  session: {
    create: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { signInWithGoogle } from "@/services/auth.service";

const PROFILE = {
  sub: "google-1",
  email: "ada@example.com",
  emailVerified: true,
  name: "Ada Lovelace",
  avatarUrl: "https://lh3.googleusercontent.com/a/abc",
};

type Row = Record<string, unknown>;

/** Answers each user lookup by the field it is keyed on. */
function routeLookups(rows: { byGoogleId?: Row | null; byEmail?: Row | null; byId?: Row | null }) {
  prismaMock.user.findUnique.mockImplementation(async ({ where }: { where: Row }) => {
    if ("googleId" in where) return rows.byGoogleId ?? null;
    if ("email" in where) return rows.byEmail ?? null;
    if ("id" in where) return rows.byId ?? null;
    return null;
  });
}

describe("signInWithGoogle linking guard", () => {
  beforeEach(() => {
    prismaMock.user.findUnique.mockReset();
    prismaMock.user.create.mockReset();
    prismaMock.user.update.mockReset();
    prismaMock.session.create.mockReset();
  });

  it("refuses a password account without linking it or creating a session", async () => {
    routeLookups({ byEmail: { id: "user-1", passwordHash: "$2a$12$storedhash" } });

    await expect(signInWithGoogle(PROFILE)).rejects.toThrow(
      "An account with this email already exists. Sign in with your password instead.",
    );
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(prismaMock.user.create).not.toHaveBeenCalled();
    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it("marks a verified Gmail account on the first sign-in", async () => {
    routeLookups({});
    await signInWithGoogle({ ...PROFILE, email: "person@gmail.com" });
    expect(prismaMock.user.create.mock.calls[0][0].data.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("verifies an existing Google identity only when its stored address matches", async () => {
    const profile = { ...PROFILE, email: "person@gmail.com" };
    routeLookups({ byGoogleId: { id: "u" }, byId: { email: profile.email } });
    await signInWithGoogle(profile);
    expect(prismaMock.user.update.mock.calls[0][0].data.emailVerifiedAt).toBeInstanceOf(Date);
    routeLookups({ byGoogleId: { id: "u" }, byId: { email: "old@gmail.com" } });
    await signInWithGoogle(profile);
    expect(prismaMock.user.update.mock.calls[1][0].data.emailVerifiedAt).toBeUndefined();
  });

  it("never replaces a different linked Google identity", async () => {
    routeLookups({ byEmail: { id: "another", googleId: "other-sub" } });
    await expect(signInWithGoogle(PROFILE)).rejects.toThrow("already exists");
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("creates a new Google account when the email is unknown", async () => {
    routeLookups({});
    prismaMock.user.create.mockResolvedValue({ id: "user-2", email: PROFILE.email, name: PROFILE.name });

    await expect(signInWithGoogle(PROFILE)).resolves.toEqual({
      id: "user-2",
      email: PROFILE.email,
      name: PROFILE.name,
    });
    expect(prismaMock.user.create).toHaveBeenCalledWith({
      data: { email: PROFILE.email, name: PROFILE.name, googleId: PROFILE.sub, avatarUrl: PROFILE.avatarUrl },
      select: { id: true, email: true, name: true },
    });
  });

  it("signs in an account already linked to this Google id", async () => {
    routeLookups({ byGoogleId: { id: "user-3" }, byId: { name: "Ada Lovelace" } });
    prismaMock.user.update.mockResolvedValue({ id: "user-3", email: PROFILE.email, name: PROFILE.name });

    await expect(signInWithGoogle(PROFILE)).resolves.toEqual({
      id: "user-3",
      email: PROFILE.email,
      name: PROFILE.name,
    });
    // The email lookup is never reached, so a linked account is not subject to the guard.
    expect(prismaMock.user.findUnique.mock.calls.map(([args]) => args.where)).toEqual([
      { googleId: PROFILE.sub },
      { id: "user-3" },
    ]);
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "user-3" },
      data: { avatarUrl: PROFILE.avatarUrl },
      select: { id: true, email: true, name: true },
    });
  });
});
