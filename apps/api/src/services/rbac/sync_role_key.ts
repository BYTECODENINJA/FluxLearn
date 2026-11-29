// Keep User.roleKeys in sync with the userroles + roles collections.
//
// The `userroles` collection is the source of truth for who holds what role.
// Every API path that mutates `userroles` MUST call this immediately after
// the write so the User document's denormalized cache stays accurate. Reads can
// then use `user.roleKeys` directly for display / search without a join.
//
// Security-critical reads (auth middleware, permission checks) MUST still go
// through resolveUserPermissions() - that's the join-based path and is what
// the API enforces against. roleKeys is for display only.

import type { Types } from "mongoose";
import { User, UserRole, Role } from "@fluxlearn/db";

export async function syncUserRoleKeys(userId: Types.ObjectId): Promise<void> {
  const memberships = await UserRole.find({ userId });
  if (memberships.length === 0) {
    await User.updateOne({ _id: userId }, { $set: { roleKeys: [] } });
    return;
  }
  const roleIds = memberships.map((m) => m.roleId);
  const roles = await Role.find({ _id: { $in: roleIds } }).select("key");
  const keyById = new Map(roles.map((r) => [r._id.toString(), r.key]));

  const roleKeys = memberships
    .map((m) => ({
      key: keyById.get(m.roleId.toString()) ?? "",
      schoolId: m.schoolId,
    }))
    .filter((r) => r.key.length > 0);

  await User.updateOne({ _id: userId }, { $set: { roleKeys } });
}

// Bulk variant for the backfill script - same semantics, one user at a time
// to keep the implementation simple. The collection is small (platform users
// + per-school members), so iteration is fine.
export async function syncRoleKeysForAll(): Promise<{ updated: number }> {
  const userIds = await UserRole.distinct("userId");
  for (const id of userIds) {
    await syncUserRoleKeys(id as Types.ObjectId);
  }
  return { updated: userIds.length };
}
