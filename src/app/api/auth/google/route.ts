import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { googleAuthorizationUrl, googleConfigured, appUrl } from "@/lib/google";

/**
 * Starts Google sign-in. The random `state` cookie protects against login CSRF.
 * The cookie is set on the redirect response itself, so it is always sent back with the browser.
 */
export async function GET() {
  if (!googleConfigured()) {
    return NextResponse.redirect(`${appUrl()}/login?error=google_not_configured`);
  }
  const state = crypto.randomBytes(16).toString("base64url");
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
