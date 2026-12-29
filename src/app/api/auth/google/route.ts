import crypto from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import { googleAuthorizationUrl, googleConfigured, appUrl } from "@/lib/google";

/**
 * Starts Google sign-in. The random `state` cookie protects against login CSRF.
 * The cookie is set on the redirect response itself, so it is always sent back with the browser.
 */
export async function GET(req: Request) {
  const join = z.literal("/join").safeParse(new URL(req.url).searchParams.get("next")).success;
  if (!googleConfigured()) {
    return NextResponse.redirect(`${appUrl()}/login?error=google_not_configured${join ? '&next=/join' : ''}`);
  }
  const state = (join ? "join." : "") + crypto.randomBytes(16).toString("base64url");
  const res = NextResponse.redirect(googleAuthorizationUrl(state));
  res.cookies.set("oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
