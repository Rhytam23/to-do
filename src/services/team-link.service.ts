import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { hashToken, newToken } from "@/lib/session";
import { enforceRateLimit } from "./rate-limit.service";
import { lockTeam, requireMembership } from "./team.service";
import type { JoinInput, JoinPreview, LinkAction } from "@/features/teams/join";

const lifetime = 7 * 24 * 60 * 60_000;

export async function manageLink(userId: string, teamId: string, input: LinkAction) {
  await requireMembership(userId, teamId, { role: "lead" });
  if (input.action === "create") {
    await enforceRateLimit([{ key: "team-link:" + teamId, limit: 20, windowMs: 3600_000 }]);
  }
  return prisma.$transaction(async (tx) => {
    await lockTeam(tx, teamId);
    await requireMembership(userId, teamId, { role: "lead" }, tx);
    const link = await tx.teamInviteLink.findUnique({ where: { teamId } });
    if (input.action === "create") {
      if (link && link.expiresAt.getTime() > Date.now()) {
        throw errors.conflict("A link already exists. Revoke it before creating another.");
      }
      if (link) await tx.teamInviteLink.delete({ where: { id: link.id } });
      const token = newToken();
      const created = await tx.teamInviteLink.create({
        data: { teamId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + lifetime) },
        select: { id: true },
      });
      return { linkId: created.id, token };
    }

    if (!link) throw errors.notFound("Invitation link");
    if (input.action === "revoke") {
      if (link.id !== input.linkId) throw errors.conflict("The invitation link changed.");
      await tx.teamInviteLink.delete({ where: { id: link.id } });
      return { ok: true };
    }
    if (link.expiresAt.getTime() <= Date.now()) throw errors.conflict("The link expired.");
    const request = await tx.teamJoinRequest.findFirst({
      where: { id: input.requestId, linkId: link.id, status: "pending" },
      select: { userId: true },
    });
    if (!request) throw errors.notFound("Pending request");
    const approve = input.action === "approve";
    await tx.teamJoinRequest.update({
      where: { id: input.requestId },
      data: { status: approve ? "approved" : "declined" },
    });
    if (approve) {
      const member = { teamId, userId: request.userId };
      await tx.teamMembership.upsert({
        where: { teamId_userId: member }, create: { ...member, role: "member" }, update: {},
      });
    }
    return { ok: true };
  });
}

export async function useLink(userId: string, input: JoinInput): Promise<JoinPreview> {
  await enforceRateLimit([{ key: "join:" + userId, limit: 60, windowMs: 60_000 }]);
  const tokenHash = hashToken(input.token);
  const invalid = () => errors.badRequest("This link is invalid, expired or revoked. Ask a lead for a new link.");
  const ref = await prisma.teamInviteLink.findUnique({ where: { tokenHash }, select: { teamId: true } });
  if (!ref) throw invalid();
  const { teamId } = ref;
  return prisma.$transaction(async (tx) => {
    if (input.action === "request") await lockTeam(tx, teamId);
    const link = await tx.teamInviteLink.findUnique({
      where: { tokenHash },
      select: {
        id: true, expiresAt: true,
        team: { select: { name: true, memberships: { where: { userId }, select: { id: true } } } },
        requests: { where: { userId }, select: { status: true } },
      },
    });
    if (!link || link.expiresAt.getTime() <= Date.now()) throw invalid();
    const teamName = link.team.name;
    if (link.team.memberships.length) return { teamName, status: "member", teamId };
    // A declined request or a former member cannot reapply on the same link.
    const previous = link.requests[0];
    if (previous) return { teamName, status: previous.status === "pending" ? "pending" : "declined" };
    if (input.action === "preview") return { teamName, status: "available" };
    await tx.teamJoinRequest.create({ data: { linkId: link.id, userId } });
    return { teamName, status: "pending" };
  });
}
