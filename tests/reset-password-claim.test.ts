import { beforeEach, describe, expect, it, vi } from "vitest";

// Issue #86: a reset link can be used once, even when two requests race.
const prismaMock = vi.hoisted(() => {
  const tx = {
    passwordResetToken: { updateMany: vi.fn() },
    user: { update: vi.fn() },
    session: { deleteMany: vi.fn() },
  };
  return {
    tx,
    passwordResetToken: { findUnique: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/password", () => ({
  hashPassword: vi.fn(async () => "new-hash"),
  verifyPassword: vi.fn(),
  DUMMY_HASH: "dummy",
}));
vi.mock("@/lib/mailer", () => ({ mailer: { send: vi.fn() } }));

import { resetPassword } from "@/services/auth.service";

const RECORD = { id: "rt1", userId: "u1", usedAt: null, expiresAt: new Date(Date.now() + 60_000) };

describe("resetPassword single use (issue #86)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.passwordResetToken.findUnique.mockResolvedValue(RECORD);
    prismaMock.tx.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.tx.user.update.mockResolvedValue({});
    prismaMock.tx.session.deleteMany.mockResolvedValue({});
  });

  it("claims the token with a conditional update and resets the password", async () => {
    await resetPassword("raw-token", "new password 123");

    expect(prismaMock.tx.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { id: "rt1", usedAt: null, expiresAt: { gt: expect.any(Date) } },
      data: { usedAt: expect.any(Date) },
    });
    expect(prismaMock.tx.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { passwordHash: "new-hash" } });
    expect(prismaMock.tx.session.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
  });

  it("rejects a second use when another request claimed the token first", async () => {
    prismaMock.tx.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

    await expect(resetPassword("raw-token", "new password 123")).rejects.toMatchObject({ status: 400 });
    expect(prismaMock.tx.user.update).not.toHaveBeenCalled();
    expect(prismaMock.tx.session.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects an already-used token before any write", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue({ ...RECORD, usedAt: new Date() });

    await expect(resetPassword("raw-token", "new password 123")).rejects.toMatchObject({ status: 400 });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
