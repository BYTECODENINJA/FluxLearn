"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import type { Role } from "@fluxlearn/types/roles";
import { LogoLockup } from "@/components/brand/logo_mark";
import { useAuth } from "@/providers/auth_provider";
import { currentNextPath, loginHref } from "@/lib/safe_next";

interface Props {
  // Allowed roles. The user's primary role must be one of these to render.
  allow: Role[];
  // Where to send the user if they're authenticated but not allowed. Defaults
  // to /welcome which always exists for the base `user` role.
  forbiddenRedirect?: string;
  // Where to send the user if they have no session. Defaults to /login with
  // the current path + query as `next=` so the post-login redirect lands
  // here with its query intact (e.g. /admin-transfer?token=…).
  loginRedirect?: string;
  children: React.ReactNode;
}

// Second layer of defense for role-gated route trees (proxy.ts is the first).
// proxy.ts only checks cookie *presence* - if a session expired or the cookie
// is for a non-admin user, the edge layer still lets them through. This
// component checks the resolved role from /auth/me and redirects them away.
//
// Render order:
//   1. While loading -> show a tiny placeholder so we don't flash the children
//   2. No user -> redirect to /login?next=<here>
//   3. Wrong role -> redirect to forbiddenRedirect
//   4. Allowed -> render children
export function RequireRole({
  allow,
  forbiddenRedirect = "/welcome",
  loginRedirect,
  children,
}: Props) {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      const here =
        typeof window !== "undefined" ? currentNextPath(window.location) : "";
      const target = (loginRedirect ?? loginHref(here)) as Route;
      router.replace(target);
      return;
    }
    if (!user.role || !allow.includes(user.role)) {
      router.replace(forbiddenRedirect as Route);
    }
  }, [loading, user, allow, forbiddenRedirect, loginRedirect, router]);

  if (loading || !user || !user.role || !allow.includes(user.role)) {
    return (
      <div className="bg-muted/40 grid min-h-dvh place-items-center px-4">
        <div className="bg-card w-full max-w-sm rounded-3xl border px-8 py-10 text-center shadow-sm">
          <LogoLockup className="justify-center" markClassName="size-11" />
          <p className="mt-6 text-base font-semibold tracking-tight">
            Checking access
          </p>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            Confirming your session before this page opens.
          </p>
          <div className="bg-muted mx-auto mt-6 h-1 w-28 overflow-hidden rounded-full">
            <div className="bg-primary h-full w-1/2 animate-pulse rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
