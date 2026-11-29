// Given a (userId, schoolId|null) pair, resolve the user's active role + the
// set of permission keys they hold. Cached for the lifetime of the request.

import type { Types } from "mongoose";
import { UserRole, Role, RolePermission, Permission } from "@fluxlearn/db";
import type { Permision as PermKey } from "@fluxlearn/types/permisions";
import type { Role as RoleKey } from "@fluxlearn/types/roles";

export interface ResolvedRoles {
  primaryRole: RoleKey;
  permissions: ReadonlySet<PermKey>;
}

export async function resolveUserPermissions(
  userId: Types.ObjectId,
  schoolId: Types.ObjectId | null
): Promise<ResolvedRoles | null> {
  // Platform context: only super_admin (schoolId null on user_roles).
  // Tenant context: the user must hold >=1 role for that schoolId.
  const filter = schoolId ? { userId, schoolId } : { userId, schoolId: null };
  const userRoles = await UserRole.find(filter);
  if (userRoles.length === 0) return null;

  const roleIds = userRoles.map((ur) => ur.roleId);
  const roles = await Role.find({ _id: { $in: roleIds } });
  if (roles.length === 0) return null;

  const primaryRole = pickPrimaryRole(roles.map((r) => r.key as RoleKey));

  const rolePerms = await RolePermission.find({ roleId: { $in: roleIds } });
  const permIds = rolePerms.map((rp) => rp.permissionId);
  const perms = await Permission.find({ _id: { $in: permIds } });
  const permissions = new Set<PermKey>(perms.map((p) => p.key as PermKey));

  return { primaryRole, permissions };
}

// Highest-privilege role wins.
const RANK: Record<RoleKey, number> = {
  super_admin: 100,
  school_admin: 90,
  principal: 80,
  vice_principal: 70,
  accountant: 60,
  teacher: 50,
  staff: 40,
  parent: 20,
  student: 10,
  user: 5,
};

function pickPrimaryRole(keys: RoleKey[]): RoleKey {
  return keys.sort((a, b) => RANK[b] - RANK[a])[0]!;
}
