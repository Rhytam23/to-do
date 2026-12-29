import { getCurrentUser } from "@/lib/session";
import { googleConfigured } from "@/lib/google";
import { JoinTeam } from "@/components/teams/join-team";

export const metadata = { title: "Join a team", robots: { index: false, follow: false } };

export default async function JoinPage() {
  const user = await getCurrentUser();
  return <JoinTeam email={user?.email ?? null} google={googleConfigured()} />;
}
