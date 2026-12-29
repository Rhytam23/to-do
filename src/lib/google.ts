/**
 * Minimal Google OAuth 2.0 (authorization code flow) without an SDK.
 * Needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and APP_URL.
 */

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleRedirectUri(): string {
  return `${appUrl()}/api/auth/google/callback`;
}

export function googleAuthorizationUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  hostedDomain?: string;
  name: string | null;
  /** https URL of the profile photo, or null when Google sends none. */
  avatarUrl: string | null;
}

/** The subset of the OpenID userinfo response that we use. */
export interface GoogleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  hd?: string;
  name?: string;
  picture?: string;
}

/** Maps the userinfo response to our profile. Pure, so it is unit-tested. Throws when there is no email. */
export function profileFromUserInfo(info: GoogleUserInfo): GoogleProfile {
  if (!info.email) throw new Error("Google account has no email address.");
  if (!info.sub) throw new Error("Missing Google user id.");
  const name = info.name?.trim() || null;
  const picture = info.picture && info.picture.startsWith("https://") ? info.picture : null;
  return {
    sub: info.sub,
    email: info.email.toLowerCase(),
    emailVerified: info.email_verified === true,
    ...(info.hd ? { hostedDomain: info.hd } : {}),
    name,
    avatarUrl: picture,
  };
}

/** Exchanges an authorization code for the user's profile. Throws on any failure. */
export async function fetchGoogleProfile(code: string): Promise<GoogleProfile> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error(`Google token exchange failed: ${tokenRes.status}`);
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!infoRes.ok) throw new Error(`Google userinfo failed: ${infoRes.status}`);
  const info = (await infoRes.json()) as GoogleUserInfo;
  return profileFromUserInfo(info);
}

/** Google may have verified a third-party mailbox only when the account was created. */
export function googleOwnsMailbox(profile: GoogleProfile): boolean {
  return profile.emailVerified && (profile.email.endsWith("@gmail.com") || Boolean(profile.hostedDomain));
}
