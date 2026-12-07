import type { Permision } from "@fluxlearn/types/permisions";
import type { Role } from "@fluxlearn/types/roles";

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role | null;
  schoolId: string | null;
  permissions: Permision[];
  emailVerifiedAt: Date | null;
  avatarUrl: string | null;
}

export function userCan(user: AuthUser | null, permission: Permision): boolean {
  if (!user) return false;
  return user.permissions.includes(permission);
}

export function userCanAny(
  user: AuthUser | null,
  permissions: readonly Permision[]
): boolean {
  if (!user) return false;
  return permissions.some((p) => user.permissions.includes(p));
}
