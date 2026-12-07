import { z } from "zod";

/** Pure definitions shared by the server, the client and the tests. No Prisma or Next imports here. */

export const DEFAULT_VIEWS = ["today", "upcoming", "all", "inbox"] as const;
export type DefaultView = (typeof DEFAULT_VIEWS)[number];

export const DEFAULT_SORTS = ["manual", "due", "priority", "created", "title"] as const;
export type DefaultSort = (typeof DEFAULT_SORTS)[number];

export const NAME_MAX = 80;

/** The only host whose profile pictures are allowed through next/image (see next.config.ts). */
export const GOOGLE_AVATAR_HOST = "lh3.googleusercontent.com";

/** True only for an https URL on the Google profile-image host. Anything else shows initials. */
export function isGoogleAvatarUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === GOOGLE_AVATAR_HOST;
  } catch {
    return false;
  }
}

/** PATCH /api/me body. Every field is optional; an empty body is rejected. */
export const profileUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(NAME_MAX, `Name must be ${NAME_MAX} characters or fewer.`)
      .optional(),
    defaultView: z.enum(DEFAULT_VIEWS).optional(),
    defaultSort: z.enum(DEFAULT_SORTS).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update.");

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

/** The preferences the rest of the app reads through useUserPrefs(). */
export interface UserPrefs {
  defaultView: DefaultView;
  defaultSort: DefaultSort;
}

export const DEFAULT_PREFS: UserPrefs = { defaultView: "today", defaultSort: "manual" };

/** Narrows a stored string back to a known value, falling back to the default. */
export function asDefaultView(value: string): DefaultView {
  return (DEFAULT_VIEWS as readonly string[]).includes(value) ? (value as DefaultView) : DEFAULT_PREFS.defaultView;
}

export function asDefaultSort(value: string): DefaultSort {
  return (DEFAULT_SORTS as readonly string[]).includes(value) ? (value as DefaultSort) : DEFAULT_PREFS.defaultSort;
}
