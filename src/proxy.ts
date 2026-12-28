import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic gate: redirects based on whether a session cookie exists.
 * It does NOT validate the session (that needs the database). Every protected page and
 * API route re-checks the session on the server, so this is a UX redirect, not security.
 */
const SESSION_COOKIE = "todo_session";
const PROTECTED_PREFIXES = [
  "/home",
  "/needs-attention",
  "/today",
  "/upcoming",
  "/all",
  "/completed",
  "/inbox",
  "/archived",
  "/project",
  "/teams",
  "/calendar",
  "/analytics",
  "/import",
];
const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!signedIn && isProtected) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }
  // A cookie whose session no longer exists (signed out everywhere, or expired) would otherwise send
  // /login -> /home -> /login forever. The protected layout adds ?expired=1 when it sends people back.
  const sessionEnded = request.nextUrl.searchParams.has("expired");
  if (signedIn && !sessionEnded && AUTH_PAGES.includes(pathname)) {
    return NextResponse.redirect(new URL("/teams", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
