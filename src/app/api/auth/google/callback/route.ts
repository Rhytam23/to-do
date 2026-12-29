import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { cookies } from "next/headers";
import { appUrl, fetchGoogleProfile } from "@/lib/google";
import { createSession } from "@/lib/session";
import { signInWithGoogle } from "@/services/auth.service";

function fail(code: string, join: boolean) {
  return NextResponse.redirect(`${appUrl()}/login?error=${code}${join ? "&next=/join" : ""}`);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");
  const join = expected?.startsWith("join.") ?? false;

  if (!code || !state || !expected || state !== expected) return fail("google_state", join);

  try {
    const profile = await fetchGoogleProfile(code);
    const user = await signInWithGoogle(profile);
    await createSession(user.id);
    return NextResponse.redirect(`${appUrl()}${join ? "/join" : "/teams"}`);
  } catch (err) {
    return fail(err instanceof AppError && err.status === 409 ? "google_conflict" : "google_failed", join);
  }
}

