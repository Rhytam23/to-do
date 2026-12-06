import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import {
  asDefaultSort,
  asDefaultView,
  type DefaultSort,
  type DefaultView,
  type ProfileUpdate,
} from "@/types/user";

/** What the app may show about the signed-in user. The password hash is never selected. */
export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  defaultView: DefaultView;
  defaultSort: DefaultSort;
}

const profileSelect = {
  id: true,
  email: true,
  name: true,
  avatarUrl: true,
  defaultView: true,
  defaultSort: true,
} as const;

type Row = { id: string; email: string; name: string | null; avatarUrl: string | null; defaultView: string; defaultSort: string };

function toProfile(row: Row): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatarUrl,
    defaultView: asDefaultView(row.defaultView),
    defaultSort: asDefaultSort(row.defaultSort),
  };
}

export async function getUserProfile(userId: string): Promise<UserProfile> {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: profileSelect });
  if (!row) throw errors.unauthorized();
  return toProfile(row);
}

/**
 * Updates the signed-in user's own profile. The caller passes the id from the session, so a user
 * can only ever write their own row. An empty name clears it (stored as null).
 */
export async function updateUserProfile(userId: string, input: ProfileUpdate): Promise<UserProfile> {
  const data: { name?: string | null; defaultView?: DefaultView; defaultSort?: DefaultSort } = {};
  if (input.name !== undefined) data.name = input.name === "" ? null : input.name;
  if (input.defaultView !== undefined) data.defaultView = input.defaultView;
  if (input.defaultSort !== undefined) data.defaultSort = input.defaultSort;

  const row = await prisma.user.update({ where: { id: userId }, data, select: profileSelect });
  return toProfile(row);
}
