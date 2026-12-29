import { json, readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { joinInput } from "@/features/teams/join";
import { useLink } from "@/services/team-link.service";

export const POST = route(async (req) => {
  const user = await requireUser();
  return json(await useLink(user.id, joinInput.parse(await readJson(req))));
});
