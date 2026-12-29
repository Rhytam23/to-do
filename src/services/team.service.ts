import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError, errors } from "@/lib/errors";
import { verifiedEmail } from "./email-verification.service";
import { mailer } from "@/lib/mailer";
import type { CurrentUser } from "@/lib/session";
import { taskInclude, toTask } from "@/services/task.service";
import { canRemoveMember, isLead, toTeamRole, type TeamRole } from "@/features/teams/roles";
import { canAnswerInvitation, findInvitationConflict, normalizeEmail } from "@/features/teams/invitations";
import { PHASE_STATUSES, sameIdSet, type PhaseStatus } from "@/features/teams/phases";
import { createHash } from "node:crypto";
import { truncateList } from "@/features/tasks/truncate";
import type {
  InviteInput,
  PhaseCreateInput,
  PhaseUpdateInput,
  TeamCreateInput,
} from "@/features/teams/schemas";
import type {
  TeamDetail,
  TeamInvitation,
  TeamMember,
  TeamPendingInvitation,
  TeamPhase,
  TeamSnapshot,
  TeamSummary,
} from "@/types/team";

/*
 * Team service: every team query and mutation goes through requireMembership, so
 * membership is checked on the server each time. A non-member gets 404 and cannot
 * tell whether the team exists. A member without the needed role gets 403.
 */

export interface TeamAccess {
  userId: string;
  teamId: string;
  role: TeamRole;
}

export function forbidden(message: string): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

/** Loads the caller's membership in a team, or throws. Pass `role: "lead"` for Lead-only actions. */
export async function requireMembership(
  userId: string,
  teamId: string,
  opts: { role?: TeamRole } = {},
  db: Prisma.TransactionClient = prisma,
): Promise<TeamAccess> {
  const row = await db.teamMembership.findUnique({
    where: { teamId_userId: { teamId, userId } },
    select: { role: true },
  });
  if (!row) throw errors.notFound("Team");
  const role = toTeamRole(row.role);
  if (opts.role === "lead" && !isLead(role)) throw forbidden("Only a Lead can do that.");
  return { userId, teamId, role };
}

/** Serialises writes to one team (roster, invitations, roadmap) inside a transaction. */
export async function lockTeam(tx: Prisma.TransactionClient, teamId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${teamId} FOR UPDATE`;
}

function asPhaseStatus(value: string): PhaseStatus {
  return (PHASE_STATUSES as readonly string[]).includes(value) ? (value as PhaseStatus) : "upcoming";
}

function displayName(user: { name: string | null; email: string }): string {
  return user.name?.trim() || user.email;
}

function sortMembers(members: TeamMember[]): TeamMember[] {
  return [...members].sort((a, b) => {
    if (a.role !== b.role) return a.role === "lead" ? -1 : 1;
    return displayName({ name: a.name, email: a.email }).localeCompare(displayName({ name: b.name, email: b.email }));
  });
}

function toMember(row: {
  role: string;
  createdAt: Date;
  user: { id: string; name: string | null; email: string };
}): TeamMember {
  return {
    userId: row.user.id,
    name: row.user.name,
    email: row.user.email,
    role: toTeamRole(row.role),
    joinedAt: row.createdAt.toISOString(),
  };
}

export async function createTeam(user: CurrentUser, input: TeamCreateInput): Promise<TeamSummary> {
  const team = await prisma.team.create({
    data: {
      name: input.name,
      description: input.description ?? "",
      createdById: user.id,
      memberships: { create: { userId: user.id, role: "lead" } },
    },
    select: { id: true, name: true, description: true, createdAt: true },
  });
  return {
    id: team.id,
    name: team.name,
    description: team.description,
    role: "lead",
    memberCount: 1,
    createdAt: team.createdAt.toISOString(),
  };
}

/** Teams the signed-in user belongs to. */
export async function listMyTeams(userId: string): Promise<TeamSummary[]> {
  const rows = await prisma.teamMembership.findMany({
    where: { userId },
    orderBy: { team: { name: "asc" } },
    select: {
      role: true,
      team: {
        select: {
          id: true,
          name: true,
          description: true,
          createdAt: true,
          _count: { select: { memberships: true } },
        },
      },
    },
  });
  return rows.map((row) => ({
    id: row.team.id,
    name: row.team.name,
    description: row.team.description,
    role: toTeamRole(row.role),
    memberCount: row.team._count.memberships,
    createdAt: row.team.createdAt.toISOString(),
  }));
}

/** Team header and roster. Pending invitations are included only for Leads. */
export async function getTeamDetail(userId: string, teamId: string): Promise<TeamDetail> {
  const access = await requireMembership(userId, teamId);
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      memberships: {
        select: { role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  if (!team) throw errors.notFound("Team");

  let pendingInvitations: TeamPendingInvitation[] = [];
  if (isLead(access.role)) {
    const invitations = await prisma.teamInvitation.findMany({
      where: { teamId, status: "pending" },
      orderBy: { createdAt: "asc" },
      select: { id: true, email: true, createdAt: true },
    });
    pendingInvitations = invitations.map((i) => ({ id: i.id, email: i.email, createdAt: i.createdAt.toISOString() }));
  }

  const members = sortMembers(team.memberships.map(toMember));
  return {
    id: team.id,
    name: team.name,
    description: team.description,
    role: access.role,
    memberCount: members.length,
    createdAt: team.createdAt.toISOString(),
    members,
    pendingInvitations,
  };
}

/** Lead only. Refuses to remove the last Lead. Removing the Lead's own membership goes through the same check. */
export async function removeMember(userId: string, teamId: string, targetUserId: string): Promise<void> {
  const access = await requireMembership(userId, teamId, { role: "lead" });
  await prisma.$transaction(async (tx) => {
    await lockTeam(tx, teamId);
    const target = await tx.teamMembership.findUnique({
      where: { teamId_userId: { teamId, userId: targetUserId } },
      select: { role: true },
    });
    if (!target) throw errors.notFound("Member");

    const leadCount = await tx.teamMembership.count({ where: { teamId, role: "lead" } });
    const decision = canRemoveMember(access.role, target.role, leadCount);
    if (!decision.allowed) {
      if (decision.reason === "last_lead") {
        throw errors.conflict("A team must keep at least one Lead.");
      }
      throw forbidden("Only a Lead can remove members.");
    }

    await tx.teamMembership.delete({ where: { teamId_userId: { teamId, userId: targetUserId } } });
  });
}

/** Lead only. Creates a pending invitation, rejecting duplicates, and sends a notification. */
export async function inviteMember(
  user: CurrentUser,
  teamId: string,
  input: InviteInput,
): Promise<TeamPendingInvitation> {
  await requireMembership(user.id, teamId, { role: "lead" });
  const email = normalizeEmail(input.email);

  const team = await prisma.team.findUnique({ where: { id: teamId }, select: { name: true } });
  if (!team) throw errors.notFound("Team");

  const invitee = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });

  const invitation = await prisma.$transaction(async (tx) => {
    await lockTeam(tx, teamId);
    const isMember = invitee
      ? (await tx.teamMembership.findUnique({
          where: { teamId_userId: { teamId, userId: invitee.id } },
          select: { id: true },
        })) !== null
      : false;
    const hasPending =
      (await tx.teamInvitation.findFirst({ where: { teamId, email, status: "pending" }, select: { id: true } })) !== null;

    const conflict = findInvitationConflict({ isMember, hasPending });
    if (conflict) throw errors.conflict(conflict.message);

    return tx.teamInvitation.create({
      data: { teamId, email, invitedById: user.id, invitedUserId: invitee?.id ?? null },
      select: { id: true, email: true, createdAt: true },
    });
  });

  try {
    await mailer.send({
      to: email,
      subject: `You're invited to join ${team.name} on To-do`,
      text: `A team Lead invited you to join "${team.name}". Sign in and open Team invitations in the top bar. Verify your email there to accept or decline.`,
    });
  } catch (err) {
    // The invitation is saved either way; the Lead can see it as pending.
    console.error("[teams] invitation notification failed", err);
  }

  return { id: invitation.id, email: invitation.email, createdAt: invitation.createdAt.toISOString() };
}

/** Pending invitations addressed to the signed-in user's email. */
export async function listMyInvitations(user: CurrentUser): Promise<TeamInvitation[] | null> {
  if (!(await verifiedEmail(user))) return null;
  const rows = await prisma.teamInvitation.findMany({
    where: { email: normalizeEmail(user.email), status: "pending" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      teamId: true,
      createdAt: true,
      team: { select: { name: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    teamId: row.teamId,
    teamName: row.team.name,
    invitedByName: row.invitedBy.name?.trim() || null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Accept or reject an invitation. Only the invited email may answer, and the answer is
 * written with a conditional update, so an invitation can be answered once.
 */
export async function answerInvitation(
  user: CurrentUser,
  invitationId: string,
  action: "accept" | "reject",
): Promise<{ teamId: string; status: "accepted" | "rejected" }> {
  if (!(await verifiedEmail(user))) throw forbidden("Verify your email first.");
  const invitation = await prisma.teamInvitation.findUnique({
    where: { id: invitationId },
    select: { id: true, teamId: true, email: true, status: true },
  });
  if (!invitation) throw errors.notFound("Invitation");

  const decision = canAnswerInvitation(invitation, user.email);
  if (!decision.allowed) {
    // Someone else's invitation is reported as not found, so it does not reveal that it exists.
    if (decision.reason === "wrong_email") throw errors.notFound("Invitation");
    throw errors.conflict("This invitation has already been answered.");
  }

  const status = action === "accept" ? "accepted" : "rejected";
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const result = await tx.teamInvitation.updateMany({
      where: { id: invitation.id, status: "pending" },
      data: { status, respondedAt: now, invitedUserId: user.id },
    });
    if (result.count !== 1) throw errors.conflict("This invitation has already been answered.");

    if (action === "accept") {
      await lockTeam(tx, invitation.teamId);
      await tx.teamJoinRequest.updateMany({
        where: { link: { teamId: invitation.teamId }, userId: user.id, status: "pending" },
        data: { status: "approved" },
      });
      await tx.teamMembership.upsert({
        where: { teamId_userId: { teamId: invitation.teamId, userId: user.id } },
        create: { teamId: invitation.teamId, userId: user.id, role: "member" },
        update: {},
      });
    }
  });

  return { teamId: invitation.teamId, status };
}

function toPhase(row: {
  id: string;
  name: string;
  targetDate: Date | null;
  status: string;
  position: number;
}): TeamPhase {
  return {
    id: row.id,
    name: row.name,
    targetDate: row.targetDate?.toISOString() ?? null,
    status: asPhaseStatus(row.status),
    position: row.position,
  };
}

/** Roadmap phases in order. Members read them. */
export async function listPhases(userId: string, teamId: string): Promise<TeamPhase[]> {
  await requireMembership(userId, teamId);
  const rows = await prisma.teamPhase.findMany({
    where: { teamId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  return rows.map(toPhase);
}

export async function createPhase(userId: string, teamId: string, input: PhaseCreateInput): Promise<TeamPhase> {
  await requireMembership(userId, teamId, { role: "lead" });
  const row = await prisma.$transaction(async (tx) => {
    await lockTeam(tx, teamId);
    const agg = await tx.teamPhase.aggregate({ where: { teamId }, _max: { position: true } });
    return tx.teamPhase.create({
      data: {
        teamId,
        name: input.name,
        targetDate: input.targetDate ? new Date(input.targetDate) : null,
        status: input.status ?? "upcoming",
        position: (agg._max.position ?? -1) + 1,
      },
    });
  });
  return toPhase(row);
}

export async function updatePhase(
  userId: string,
  teamId: string,
  phaseId: string,
  input: PhaseUpdateInput,
): Promise<TeamPhase> {
  await requireMembership(userId, teamId, { role: "lead" });
  const existing = await prisma.teamPhase.findFirst({ where: { id: phaseId, teamId }, select: { id: true } });
  if (!existing) throw errors.notFound("Phase");

  const data: Prisma.TeamPhaseUncheckedUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.targetDate !== undefined) data.targetDate = input.targetDate ? new Date(input.targetDate) : null;
  if (input.status !== undefined) data.status = input.status;

  const row = await prisma.teamPhase.update({ where: { id: phaseId }, data });
  return toPhase(row);
}

export async function deletePhase(userId: string, teamId: string, phaseId: string): Promise<void> {
  await requireMembership(userId, teamId, { role: "lead" });
  const result = await prisma.teamPhase.deleteMany({ where: { id: phaseId, teamId } });
  if (result.count === 0) throw errors.notFound("Phase");
}

/** Saves a new roadmap order. `ids` must be exactly the team's current phases. */
export async function reorderPhases(userId: string, teamId: string, ids: string[]): Promise<void> {
  await requireMembership(userId, teamId, { role: "lead" });
  await prisma.$transaction(async (tx) => {
    await lockTeam(tx, teamId);
    const existing = await tx.teamPhase.findMany({ where: { teamId }, select: { id: true } });
    if (!sameIdSet(ids, existing.map((p) => p.id))) {
      throw errors.validation("The roadmap changed. Reload the page and try again.", {
        ids: "This list must contain every phase exactly once.",
      });
    }
    for (const [index, id] of ids.entries()) {
      await tx.teamPhase.update({ where: { id }, data: { position: index } });
    }
  });
}

/**
 * Everything the team page shows, in one call. Used by the 15-second poll.
 * Roles, roster, phases and task revisions all participate in the change check.
 */
export async function getTeamSnapshot(userId: string, teamId: string, known?: string, page = 1): Promise<TeamSnapshot | null> {
  const access = await requireMembership(userId, teamId);
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      memberships: {
        select: { role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
      },
      phases: { orderBy: [{ position: "asc" }, { id: "asc" }] },
    },
  });
  if (!team) throw errors.notFound("Team");

  // Only leads see applicant addresses. Never return the link secret or its hash.
  const active = access.role === "lead" ? await prisma.teamInviteLink.findFirst({
    where: { teamId, expiresAt: { gt: new Date() } },
    select: {
      id: true, expiresAt: true,
      requests: {
        where: { status: "pending" }, orderBy: { createdAt: "asc" }, take: 100,
        select: { id: true, user: { select: { email: true, name: true, emailVerifiedAt: true } } },
      },
    },
  }) : null;
  const inviteLink = active && {
    id: active.id, expiresAt: active.expiresAt.toISOString(),
    requests: active.requests.map(({ id, user }) => ({
      id, name: user.name, email: user.email, verified: Boolean(user.emailVerifiedAt),
    })),
  };

  const revisions = await prisma.task.findMany({
    where: { teamId, deletedAt: null },
    select: { id: true, updatedAt: true, assigneeId: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * 1000,
    take: 1001,
  });
  const version = createHash("sha256").update(JSON.stringify([access, team, page, revisions, inviteLink])).digest("hex");
  if (version === known) return null;
  const { items, truncated } = truncateList(revisions, 1000);
  const cappedTasks = await prisma.task.findMany({
    where: { teamId, deletedAt: null, id: { in: items.map((t) => t.id) } },
    include: taskInclude,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return {
    version,
    inviteLink,
    viewerUserId: userId,
    role: access.role,
    team: { id: team.id, name: team.name, description: team.description },
    members: sortMembers(team.memberships.map(toMember)),
    tasks: cappedTasks.map(toTask),
    truncated,
    phases: team.phases.map(toPhase),
  };
}
