"use client";

import type { Permision } from "@fluxlearn/types/permisions";
import { useAuth } from "@/providers/auth_provider";
import { userCan, userCanAny } from "@/lib/permissions";

type CanProps = {
  fallback?: React.ReactNode;
  children: React.ReactNode;
} & (
  | { permission: Permision | readonly Permision[]; anyOf?: never }
  | { anyOf: readonly Permision[]; permission?: never }
);

// `permission` needs every listed key; `anyOf` needs at least one (for pages
// reached at different scopes, e.g. `attendance:read:all` vs `:own_classes`).
export function Can({
  permission,
  anyOf,
  fallback = null,
  children,
}: CanProps) {
  const { user } = useAuth();
  let allowed: boolean;
  if (anyOf) {
    allowed = userCanAny(user, anyOf);
  } else {
    const needed: readonly Permision[] = Array.isArray(permission)
      ? permission
      : [permission as Permision];
    allowed = needed.every((p) => userCan(user, p));
  }
  return <>{allowed ? children : fallback}</>;
}

// Hook form of <Can>, for gating row actions and buttons inline.
export function useCan(): (permission: Permision) => boolean {
  const { user } = useAuth();
  return (permission) => userCan(user, permission);
}
