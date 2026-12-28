import { it, expect, vi } from "vitest";
import { answerInvitation, listMyInvitations } from "@/services/team.service";
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findFirst: async () => ({ emailVerifiedAt: null }) } } }));
it("requires mailbox confirmation to list or answer pending invitations", async () => {
  const user = { id: "u", email: "u@example.test", name: null };
  expect(await listMyInvitations(user)).toBeNull();
  await expect(answerInvitation(user, "id", "accept")).rejects.toMatchObject({ status: 403 });
  await expect(answerInvitation(user, "id", "reject")).rejects.toMatchObject({ status: 403 });
});
