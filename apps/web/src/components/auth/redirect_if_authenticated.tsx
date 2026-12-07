"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { useAuth } from "@/providers/auth_provider";
import { safeNextPath } from "@/lib/safe_next";

// Belt-and-suspenders for /login and /signup: proxy.ts already bounces
// authenticated requests at the edge, but that only works when the
// fluxlearn_access cookie is present. If the persisted Zustand store shows a
// user (e.g. they reloaded after login but the cookie didn't make it for any
// reason), bounce them client-side too so they're never stuck on auth pages
// with a half-logged-in state.
export function RedirectIfAuthenticated({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || !user) return;
    const safeNext = safeNextPath(params.get("next"));
    const target = (safeNext ??
      (user.role === "super_admin"
        ? "/platform"
        : user.role === "user"
          ? "/welcome"
          : "/app")) as Route;
    router.replace(target);
  }, [loading, user, router, params]);

  if (!loading && user) {
    return (
      <div className="grid min-h-32 place-items-center">
        <p className="text-muted-foreground text-sm">Redirecting…</p>
      </div>
    );
  }
  return <>{children}</>;
}
