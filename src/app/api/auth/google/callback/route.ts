import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appUrl, fetchGoogleProfile } from "@/lib/google";
import { createSession } from "@/lib/session";
import { signInWithGoogle } from "@/services/auth.service";

function fail(code: string) {
  return NextResponse.redirect(`${appUrl()}/login?error=${code}`);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");

  if (!code || !state || !expected || state !== expected) return fail("google_state");

  try {
    const profile = await fetchGoogleProfile(code);
    const user = await signInWithGoogle(profile);
    await createSession(user.id);
    return NextResponse.redirect(`${appUrl()}/today`);
  } catch (err) {
    console.error("[google] sign-in failed", err);
    return fail("google_failed");
  }
}

