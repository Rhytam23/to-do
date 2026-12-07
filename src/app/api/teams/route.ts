import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { teamCreateSchema } from "@/features/teams/schemas";
import { createTeam, listMyTeams } from "@/services/team.service";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ teams: await listMyTeams(user.id) });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = teamCreateSchema.parse(await readJson(req));
  return json({ team: await createTeam(user, body) }, 201);
});
