import { json, readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { linkAction } from "@/features/teams/join";
import { manageLink } from "@/services/team-link.service";

export const POST = route<{ teamId: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { teamId } = await params;
  const result = await manageLink(user.id, teamId, linkAction.parse(await readJson(req)));
  const response = json(result);
  response.headers.set("Cache-Control", "no-store");
  return response;
});
