// Next 16 proxy.ts. - the production API mounts on the same host
// at /api/v1, so the web app does three things here:
//   1. In production, rewrite /api/* to the API origin (set via
//      INTERNAL_API_URL on the host).
//   2. Block unauthenticated access to /app/*, /platform/*, /onboarding/* by
//      checking for the fluxlearn_access cookie. Real role / permission checks
//      still happen server-side; this is a UX shortcut for the obvious "not
//      logged in" case.
//   3. Bounce already-logged-in users away from /login, /signup, and the
//      password-reset surfaces so they don't accidentally see them. The
//      cookie's presence is enough - the page would redirect them anyway
//      once /auth/me resolves, but doing it at the edge avoids the flash.

import { NextResponse, type NextRequest } from "next/server";

const ACCESS_COOKIE = "fluxlearn_access";
const PROTECTED_PREFIXES = ["/app", "/platform", "/onboarding"];
const AUTH_ONLY_PAGES = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
]);
const LOGIN_PATH = "/login";
const POST_LOGIN_PATH = "/welcome";

// Reject anything that isn't a same-origin relative path. Prevents open-
// redirect via `?next=https://attacker.example…`.
function safeNextParam(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;

  // Production: forward /api/* to the API origin.
  if (process.env.INTERNAL_API_URL && pathname.startsWith("/api/")) {
    const target = new URL(
      pathname + request.nextUrl.search,
      process.env.INTERNAL_API_URL
    );
    return NextResponse.rewrite(target);
  }

  const accessCookie = request.cookies.get(ACCESS_COOKIE);
  const isAuthenticated = Boolean(accessCookie?.value);

  // (3) Already logged in -> don't show login / signup / password-reset.
  // We don't know the user's role here (the JWT secret isn't on the edge),
  // so we bounce them to /welcome. That page checks /auth/me and forwards
  // super-admins to /platform, school staff to /app, and leaves platform
  // users on the welcome dashboard. If a ?next= was supplied (e.g. the
  // person hit a protected page first), honor it after sanitization.
  if (isAuthenticated && AUTH_ONLY_PAGES.has(pathname)) {
    const url = request.nextUrl.clone();
    const next = safeNextParam(request.nextUrl.searchParams.get("next"));
    url.pathname = next ?? POST_LOGIN_PATH;
    url.search = "";
    return NextResponse.redirect(url);
  }

  // (2) Not logged in -> keep them out of protected app surfaces.
  if (
    PROTECTED_PREFIXES.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`)
    )
  ) {
    if (!isAuthenticated) {
      const url = request.nextUrl.clone();
      url.pathname = LOGIN_PATH;
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}
