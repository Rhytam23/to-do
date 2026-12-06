import type { Metadata } from "next";
import { TeamDetailView } from "@/components/teams/team-detail-view";

export const metadata: Metadata = { title: "Team" };

export default async function Page({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  return <TeamDetailView teamId={teamId} />;
}
