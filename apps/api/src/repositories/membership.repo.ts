// School memberships (user_roles rows) for people the school created -
// teachers, staff, parents. Scoped to ctx.schoolId explicitly: user_roles has
// no soft delete, so this is the one place that removes a row.

import type { Types } from "mongoose";
import { Role, UserRole } from "@fluxlearn/db";
import type { Role as RoleKey } from "@fluxlearn/types/roles";
import type { TenantContext } from "../types/context.js";
import { syncUserRoleKeys } from "../services/rbac/sync_role_key.js";

// Removing the person's record (teacher, staff, parent) must also end their
// sign-in access to this school. Permissions resolve per request from
// user_roles, so this takes effect on their next call. Other roles the user
// holds - here or at another school - are untouched.
export async function removeTenantMembership(
  ctx: TenantContext,
  userId: Types.ObjectId | null,
  roleKey: RoleKey
): Promise<boolean> {
  if (!userId || !ctx.schoolId) return false;
  const role = await Role.findOne({ key: roleKey, schoolId: ctx.schoolId });
  if (!role) return false;
  const result = await UserRole.deleteOne({
    userId,
    roleId: role._id,
    schoolId: ctx.schoolId,
  });
  await syncUserRoleKeys(userId);
  return result.deletedCount > 0;
}

/** Distinct user ids holding any of `roleKeys` in the caller's school. */
export async function tenantMemberUserIds(
  ctx: TenantContext,
  roleKeys: readonly RoleKey[]
): Promise<Types.ObjectId[]> {
  if (!ctx.schoolId || roleKeys.length === 0) return [];
  const roles = await Role.find({
    schoolId: ctx.schoolId,
    key: { $in: roleKeys },
  }).select("_id");
  if (roles.length === 0) return [];
  const ids = (await UserRole.find({
    schoolId: ctx.schoolId,
    roleId: { $in: roles.map((r) => r._id) },
  }).distinct("userId")) as Types.ObjectId[];
  return ids;
}

/** Role keys each user holds in the caller's school. */
export async function tenantRoleKeysByUser(
  ctx: TenantContext,
  userIds?: readonly Types.ObjectId[]
): Promise<Map<string, RoleKey[]>> {
  const out = new Map<string, RoleKey[]>();
  if (!ctx.schoolId) return out;
  const [roles, rows] = await Promise.all([
    Role.find({ schoolId: ctx.schoolId }).select("key"),
    UserRole.find({
      schoolId: ctx.schoolId,
      ...(userIds ? { userId: { $in: userIds } } : {}),
    }).select("userId roleId"),
  ]);
  const keyById = new Map(
    roles.map((r) => [r._id.toString(), r.key as RoleKey])
  );
  for (const row of rows) {
    const key = keyById.get(row.roleId.toString());
    if (!key) continue;
    const list = out.get(row.userId.toString()) ?? [];
    list.push(key);
    out.set(row.userId.toString(), list);
  }
  return out;
}

/** Adds one tenant role to a user in the caller's school. Idempotent. */
export async function grantTenantRole(
  ctx: TenantContext,
  userId: Types.ObjectId,
  roleKey: RoleKey
): Promise<boolean> {
  if (!ctx.schoolId) return false;
  const role = await Role.findOne({ key: roleKey, schoolId: ctx.schoolId });
  if (!role) return false;
  const result = await UserRole.updateOne(
    { userId, roleId: role._id, schoolId: ctx.schoolId },
    { $setOnInsert: { userId, roleId: role._id, schoolId: ctx.schoolId } },
    { upsert: true }
  );
  await syncUserRoleKeys(userId);
  return result.upsertedCount > 0;
}
