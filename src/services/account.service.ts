/**
 * Account deletion and data export (issue #71).
 *
 * Team-lead rule (explicit, enforced before deletion):
 * - If the user is the ONLY Lead of a team that has other members, account deletion is
 *   refused with a clear message asking them to transfer leadership first.
 * - If the user is the only Lead and the only member of a team, that solo team is deleted.
 * - If a team has other Leads besides this user, the team is kept; the user's membership is
 *   removed by the User -> TeamMembership onDelete: Cascade when the user row is deleted.
 * - Memberships in teams the user does not lead are removed by the same cascade.
 * - Team tasks the user created stay in their team: their ownership moves to the first other Lead
 *   before the user is deleted.
 *
 * User-owned rows are removed by schema cascades on User delete: sessions, password reset
 * tokens, projects, personal tasks (and their tags/checklist/checkpoints via task cascades),
 * tags, categories, task checkpoints, calendar events, team memberships, and team
 * invitations sent by the user. Invitations addressed to the user keep the row but have
 * invitedUserId set null (onDelete: SetNull). Tasks assigned to the user in other teams
 * keep the row but have assigneeId set null (onDelete: SetNull).
 */
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { verifyPassword } from "@/lib/password";

export interface ExportedData {
  exportedAt: string;
  user: { id: string; email: string; name: string | null };
  tasks: unknown[];
  projects: unknown[];
  categories: unknown[];
  calendarEvents: unknown[];
  checkpoints: unknown[];
}

async function assertPasswordAllowsDeletion(userId: string, password: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) throw errors.unauthorized();

  // Google-only accounts have no password hash. Refuse with a clear message (no password to verify).
  if (!user.passwordHash) {
    throw errors.badRequest(
      "This account uses Google sign-in and has no password. Account deletion for Google-only accounts is not available yet.",
    );
  }

  // Same verification approach as login: bcrypt compare against the stored hash.
  // (We do not use DUMMY_HASH here because we already know the user exists and has a password.)
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) throw errors.validation("Password is incorrect.", { password: "Password is incorrect." });
}

/**
 * Permanently deletes the signed-in user's account after verifying their password.
 * Enforces the team-lead rule before deleting. Returns nothing; the caller should
 * destroy the current session cookie.
 */
export async function deleteAccount(userId: string, password: string): Promise<void> {
  await assertPasswordAllowsDeletion(userId, password);

  await prisma.$transaction(async (tx) => {
    // Teams this user leads. Lock each team row to serialize with roster changes.
    const leadMemberships = await tx.teamMembership.findMany({
      where: { userId, role: "lead" },
      select: { teamId: true },
    });

    for (const { teamId } of leadMemberships) {
      await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${teamId} FOR UPDATE`;

      const [leadCount, memberCount] = await Promise.all([
        tx.teamMembership.count({ where: { teamId, role: "lead" } }),
        tx.teamMembership.count({ where: { teamId } }),
      ]);

      const isOnlyLead = leadCount === 1;
      const hasOtherMembers = memberCount > 1;

      if (isOnlyLead && hasOtherMembers) {
        const team = await tx.team.findUnique({ where: { id: teamId }, select: { name: true } });
        const label = team?.name ? `"${team.name}"` : "a team you lead";
        throw errors.conflict(
          `You are the only Lead of ${label}, which still has other members. Transfer leadership to another member before deleting your account.`,
        );
      }

      // Solo team (only lead, only member): delete the team explicitly. This cascades
      // team memberships, invitations, phases, and team tasks.
      if (isOnlyLead && !hasOtherMembers) {
        await tx.team.delete({ where: { id: teamId } });
      }
      // If other leads exist, keep the team; the user's membership is removed by cascade below.
    }

    // Team tasks this user created belong to the team, not to them. Hand them to another Lead
    // before the user row is deleted, so the cascade does not remove them from the team.
    // Collect teams from current memberships AND from tasks the user created, so tasks left
    // behind in teams the user has since left are also handed over.
    const memberships = await tx.teamMembership.findMany({ where: { userId }, select: { teamId: true } });
    const createdTeamTasks = await tx.task.findMany({
      where: { userId, teamId: { not: null } },
      distinct: ["teamId"],
      select: { teamId: true },
    });
    const teamIds = new Set<string>();
    for (const { teamId } of memberships) teamIds.add(teamId);
    for (const { teamId } of createdTeamTasks) if (teamId) teamIds.add(teamId);

    for (const teamId of teamIds) {
      const heir = await tx.teamMembership.findFirst({
        where: { teamId, role: "lead", userId: { not: userId } },
        orderBy: { createdAt: "asc" },
        select: { userId: true },
      });
      if (!heir) {
        // Only reachable for a team whose user is the sole Lead, and that case is handled above.
        throw errors.conflict("This account still owns team tasks in a team with no other Lead. Ask a Lead to take over the team first.");
      }
      await tx.task.updateMany({ where: { userId, teamId }, data: { userId: heir.userId } });
    }

    // Deleting the user cascades user-owned rows (see file header / schema).
    await tx.user.delete({ where: { id: userId } });
  });
}

/** Returns the signed-in user's own data as a JSON-serializable export, scoped by userId. */
export async function exportUserData(userId: string): Promise<ExportedData> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  });
  if (!user) throw errors.unauthorized();

  const [tasks, projects, categories, calendarEvents, checkpoints] = await Promise.all([
    prisma.task.findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        notes: true,
        projectId: true,
        categoryId: true,
        parentId: true,
        dueAt: true,
        dueHasTime: true,
        startAt: true,
        priority: true,
        completedAt: true,
        completionRecordedAt: true,
        completionBackdated: true,
        progress: true,
        archivedAt: true,
        deletedAt: true,
        timeZone: true,
        occurrences: { select: { dueAt: true, completedAt: true } },
        recurrence: true,
        reminderAt: true,
        reminderSentAt: true,
        position: true,
        teamId: true,
        assigneeId: true,
        createdAt: true,
        updatedAt: true,
        tags: { select: { tag: { select: { name: true } } } },
        checklist: {
          orderBy: { position: "asc" },
          select: { id: true, title: true, done: true, position: true },
        },
      },
    }),
    prisma.project.findMany({
      where: { userId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, color: true, position: true, createdAt: true },
    }),
    prisma.category.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, createdAt: true },
    }),
    prisma.calendarEvent.findMany({
      where: { userId },
      orderBy: [{ startsAt: "asc" }],
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        allDay: true,
        taskId: true,
        createdAt: true,
      },
    }),
    prisma.taskCheckpoint.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, taskId: true, progress: true, note: true, createdAt: true },
    }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    user,
    tasks: tasks.map((t) => ({
      ...t,
      tags: t.tags.map((x) => x.tag.name).sort(),
    })),
    projects,
    categories,
    calendarEvents,
    checkpoints,
  };
}
