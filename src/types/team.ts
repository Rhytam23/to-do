import type { TeamRole } from "@/features/teams/roles";
import type { PhaseStatus } from "@/features/teams/phases";
import type { Task } from "@/types/task";

/** Team data as returned by the API. Dates are ISO strings. */
export interface TeamSummary {
  id: string;
  name: string;
  description: string;
  /** The signed-in user's role in this team. */
  role: TeamRole;
  memberCount: number;
  createdAt: string;
}

export interface TeamMember {
  userId: string;
  name: string | null;
  email: string;
  role: TeamRole;
  joinedAt: string;
}

export interface TeamPendingInvitation {
  id: string;
  email: string;
  createdAt: string;
}

export interface TeamDetail extends TeamSummary {
  members: TeamMember[];
  /** Only filled in for Leads. Empty for Members. */
  pendingInvitations: TeamPendingInvitation[];
}

export interface TeamPhase {
  id: string;
  name: string;
  targetDate: string | null;
  status: PhaseStatus;
  position: number;
}

/** A pending invitation shown to the invited user. */
export interface TeamInvitation {
  id: string;
  teamId: string;
  teamName: string;
  invitedByName: string | null;
  createdAt: string;
}

/** Everything the team page shows, polled about every 15 seconds. */
export interface TeamSnapshot {
  inviteLink: import("@/features/teams/join").LeadLink | null;
  /** Opaque revision for this viewer, team and page. */
  version: string;
  /** The signed-in user, so the UI can show progress controls to the assignee. */
  viewerUserId: string;
  role: TeamRole;
  team: { id: string; name: string; description: string };
  members: TeamMember[];
  tasks: Task[];
  /** True when the team has more tasks than the snapshot includes. */
  truncated?: boolean;
  phases: TeamPhase[];
}
