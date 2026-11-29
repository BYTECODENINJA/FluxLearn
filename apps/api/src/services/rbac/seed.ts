// Idempotent seeding of permissions and platform-level roles.
// Tenant-level roles are seeded per school during signup approval.

import type { Types } from "mongoose";
import {
  Permission,
  Role,
  RolePermission,
  School,
  User,
  UserRole,
} from "@fluxlearn/db";
import {
  permissions,
  type Permision as PermKey,
} from "@fluxlearn/types/permisions";
import { TENANT_ROLES, type Role as RoleKey } from "@fluxlearn/types/roles";
import { ROLE_PERMISSIONS } from "./permissions.js";
import { logger } from "../../utils/logger.js";

const ROLE_LABEL: Record<RoleKey, { name: string; description: string }> = {
  super_admin: {
    name: "Super Admin",
    description: "Platform owner. Approves schools and audits all activity.",
  },
  school_admin: {
    name: "School Admin",
    description:
      "Owner of one school. Manages every aspect of the institution.",
  },
  principal: {
    name: "Principal",
    description: "Academic head. No billing, no admin transfer.",
  },
  vice_principal: {
    name: "Vice Principal",
    description: "Configurable subset of principal.",
  },
  teacher: {
    name: "Teacher",
    description: "Manages assigned classes / sections only.",
  },
  accountant: {
    name: "Accountant",
    description: "Fees, payroll, financial reports.",
  },
  student: {
    name: "Student",
    description: "Read own profile, attendance, grades, fees.",
  },
  parent: { name: "Parent", description: "Read linked children's data only." },
  staff: {
    name: "Staff",
    description: "Non-teaching staff. Sees own attendance and salary.",
  },
  user: {
    name: "User",
    description: "Self-registered account, no school affiliation yet.",
  },
};

function humanise(key: string): string {
  const spaced = key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[:_]/)
    .join(" ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

export async function seedPermissions(): Promise<void> {
  // One bulk round trip instead of one request per key.
  await Permission.bulkWrite(
    (permissions as readonly PermKey[]).map((key) => ({
      updateOne: {
        filter: { key },
        update: { $setOnInsert: { key }, $set: { description: humanise(key) } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  logger.info({ count: permissions.length }, "permissions seeded");
}

export async function seedSuperAdminRole(): Promise<void> {
  const meta = ROLE_LABEL.super_admin;
  await Role.updateOne(
    { key: "super_admin", schoolId: null },
    {
      $setOnInsert: { key: "super_admin", schoolId: null },
      $set: { name: meta.name, description: meta.description, isSystem: true },
    },
    { upsert: true }
  );
  await wireRolePermissions("super_admin", null);
  logger.info("super_admin role seeded");
}

// `user` is a platform-level role (schoolId: null) granted to every
// self-registered account at signup so resolveUserPermissions returns a non-null
// result and the user can log in.
export async function seedUserRole(): Promise<void> {
  const meta = ROLE_LABEL.user;
  await Role.updateOne(
    { key: "user", schoolId: null },
    {
      $setOnInsert: { key: "user", schoolId: null },
      $set: { name: meta.name, description: meta.description, isSystem: true },
    },
    { upsert: true }
  );
  await wireRolePermissions("user", null);
  logger.info("user role seeded");
}

export async function seedTenantRoles(
  schoolId: Types.ObjectId,
  permIds?: PermissionIds
): Promise<void> {
  const ids = permIds ?? (await loadPermissionIds());
  // Roles are independent of each other, so wire them concurrently.
  await Promise.all(
    TENANT_ROLES.map(async (key) => {
      const meta = ROLE_LABEL[key];
      const role = await Role.findOneAndUpdate(
        { key, schoolId },
        {
          $setOnInsert: { key, schoolId },
          $set: {
            name: meta.name,
            description: meta.description,
            isSystem: true,
          },
        },
        { upsert: true, returnDocument: "after" }
      );
      await wireRolePermissions(key, schoolId, ids, role?._id);
    })
  );
  logger.info({ schoolId: schoolId.toString() }, "tenant roles seeded");
}

// Re-wire the default permissions onto every approved school's tenant roles.
// Tenant roles are otherwise seeded once, at approval, so a permission added
// to ROLE_PERMISSIONS later would never reach schools that already exist.
// Additive only (upserts) - it never removes a grant - so it is safe on every boot.
// Runs a few schools at a time with one bulk write per role, so boot stays fast
// against a remote database (it used to take ~4 s per school on Atlas).
export async function syncExistingTenantRoles(): Promise<{ schools: number }> {
  const schools = await School.find({
    status: { $in: ["active", "suspended"] },
  }).select("_id");
  const ids = await loadPermissionIds();
  const BATCH = 8;
  for (let i = 0; i < schools.length; i += BATCH) {
    await Promise.all(
      schools
        .slice(i, i + BATCH)
        .map((school) => seedTenantRoles(school._id, ids))
    );
  }
  return { schools: schools.length };
}

type PermissionIds = Map<string, Types.ObjectId>;

async function loadPermissionIds(): Promise<PermissionIds> {
  const perms = await Permission.find({}).select("_id key");
  return new Map(perms.map((p) => [p.key, p._id]));
}

async function wireRolePermissions(
  key: RoleKey,
  schoolId: Types.ObjectId | null,
  permIds?: PermissionIds,
  knownRoleId?: Types.ObjectId
): Promise<void> {
  const roleId =
    knownRoleId ?? (await Role.findOne({ key, schoolId }).select("_id"))?._id;
  if (!roleId) return;

  const ids = permIds ?? (await loadPermissionIds());
  const updates = ROLE_PERMISSIONS[key]
    .map((permissionKey) => {
      const permissionId = ids.get(permissionKey);
      if (!permissionId) return null;
      return {
        updateOne: {
          filter: { roleId, permissionId },
          update: { $setOnInsert: { roleId, permissionId } },
          upsert: true,
        },
      };
    })
    .filter((update) => update !== null);

  if (updates.length === 0) return;
  await RolePermission.bulkWrite(updates, { ordered: false });
}

async function syncUserRoleKeys(userId: Types.ObjectId): Promise<void> {
  const memberships = await UserRole.find({ userId });
  if (memberships.length === 0) {
    await User.updateOne({ _id: userId }, { $set: { roleKeys: [] } });
    return;
  }

  const roles = await Role.find({
    _id: { $in: memberships.map((m) => m.roleId) },
  }).select("key");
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
