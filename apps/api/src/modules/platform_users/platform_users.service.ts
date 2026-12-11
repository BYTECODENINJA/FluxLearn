import { Types } from "mongoose";
import { User, UserRole, Role, School } from "@fluxlearn/db";
import type {
  InvitePlatformUserInput,
  ListUsersQueryInput,
  SuspendUserInput,
  GrantUserRoleInput,
  RevokeUserRoleInput,
} from "@fluxlearn/validation/admin";
import { PLATFORM_ROLES } from "@fluxlearn/types/roles";
import { AppError } from "../../utils/envelope.js";
import { auditLogger } from "../../services/audit.service.js";
import { sendAccountInvite } from "../../services/rbac/account_invite.js";
import {
  seedSuperAdminRole,
  seedUserRole,
  seedTenantRoles,
} from "../../services/rbac/seed.js";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

interface UserListRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  isPlatformUser: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  roles: { key: string; schoolId: string | null; schoolName: string | null }[];
}

// Directory across the whole platform. Super-admin only - uses no tenant
// scoping. Filters by isPlatformUser (when scope=platform), by isActive, by
// schoolId membership, and a free-text email/name search.
export async function listUsers(
  input: ListUsersQueryInput
): Promise<{
  rows: UserListRow[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const filter: Record<string, unknown> = {};
  if (input.scope === "platform") filter.isPlatformUser = true;
  if (input.status === "active") filter.isActive = true;
  if (input.status === "inactive") filter.isActive = false;
  if (input.search) {
    const safe = input.search.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    filter.$or = [
      { email: { $regex: safe, $options: "i" } },
      { firstName: { $regex: safe, $options: "i" } },
      { lastName: { $regex: safe, $options: "i" } },
    ];
  }

  // schoolId filter requires joining UserRole - pre-resolve matching userIds.
  if (input.schoolId) {
    const memberships = await UserRole.find({
      schoolId: input.schoolId,
    }).select("userId");
    const userIds = memberships.map((m) => m.userId);
    filter._id = { $in: userIds };
  }

  const skip = (input.page - 1) * input.pageSize;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(input.pageSize),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((u) => u._id);

  const memberships = userIds.length
    ? await UserRole.find({ userId: { $in: userIds } })
    : [];
  const roleIds = Array.from(
    new Set(memberships.map((m) => m.roleId.toString()))
  );
  const roles = roleIds.length
    ? await Role.find({ _id: { $in: roleIds } }).select("key")
    : [];
  const roleKeyById = new Map(roles.map((r) => [r._id.toString(), r.key]));

  const schoolIds = Array.from(
    new Set(
      memberships
        .map((m) => m.schoolId?.toString())
        .filter((id): id is string => Boolean(id))
    )
  );
  const schools = schoolIds.length
    ? await School.find({ _id: { $in: schoolIds } }).select("name")
    : [];
  const schoolNameById = new Map(
    schools.map((s) => [s._id.toString(), s.name])
  );

  const rows = users.map<UserListRow>((u) => {
    const userMemberships = memberships.filter(
      (m) => m.userId.toString() === u._id.toString()
    );
    return {
      id: u._id.toString(),
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      isActive: u.isActive,
      isPlatformUser: u.isPlatformUser,
      emailVerifiedAt: u.emailVerifiedAt,
      createdAt: u.createdAt,
      roles: userMemberships.map((m) => {
        const sid = m.schoolId?.toString() ?? null;
        return {
          key: roleKeyById.get(m.roleId.toString()) ?? "",
          schoolId: sid,
          schoolName: sid ? (schoolNameById.get(sid) ?? null) : null,
        };
      }),
    };
  });

  return { rows, total, page: input.page, pageSize: input.pageSize };
}

// Invite a new super-admin. Creates the User with no password, assigns the
// super_admin platform role, and emails a set-password link (a password_reset
// single-use token with the invite lifetime - services/account-invite.ts).
export async function inviteSuperAdmin(
  input: InvitePlatformUserInput,
  actor: { userId: Types.ObjectId; meta: RequestMeta }
) {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new AppError(
      "CONFLICT",
      "An account with this email already exists.",
      409
    );
  }

  const superAdminRole = await Role.findOne({
    key: "super_admin",
    schoolId: null,
  });
  if (!superAdminRole) {
    throw new AppError(
      "INTERNAL_ERROR",
      "super_admin role missing - run seed.",
      500
    );
  }

  const user = await User.create({
    email: input.email.toLowerCase(),
    passwordHash: null,
    firstName: input.firstName,
    lastName: input.lastName,
    isActive: true,
    isPlatformUser: true,
    emailVerifiedAt: new Date(),
    createdBy: actor.userId,
    updatedBy: actor.userId,
  });

  await UserRole.create({
    userId: user._id,
    roleId: superAdminRole._id,
    schoolId: null,
  });

  // Best-effort: the account exists now, so an email outage must not turn
  // the invite into a 500 (a retry would say "already exists").
  const invited = await sendAccountInvite({
    user,
    roleLabel: "a platform super admin",
    schoolId: null,
  });

  await auditLogger.log(
    {
      schoolId: null,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "user.invite_platform",
      resource: "user",
      resourceId: user._id,
      after: {
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      metadata: { inviteEmail: invited ? "sent" : "failed" },
    },
    actor.meta
  );

  return { id: user._id.toString(), email: user.email };
}

export async function suspendUser(
  userId: Types.ObjectId,
  input: SuspendUserInput,
  actor: { userId: Types.ObjectId; meta: RequestMeta }
) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
  if (user._id.toString() === actor.userId.toString()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "You can't suspend your own account.",
      400
    );
  }
  if (!user.isActive) {
    throw new AppError("CONFLICT", "User is already suspended.", 409);
  }
  const before = { isActive: user.isActive };
  user.isActive = false;
  user.updatedBy = actor.userId;
  await user.save();

  await auditLogger.log(
    {
      schoolId: null,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "user.suspend",
      resource: "user",
      resourceId: user._id,
      before,
      after: { isActive: user.isActive },
      metadata: input.reason ? { reason: input.reason } : undefined,
    },
    actor.meta
  );
  return user;
}

export async function reactivateUser(
  userId: Types.ObjectId,
  actor: { userId: Types.ObjectId; meta: RequestMeta }
) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
  if (user.isActive) {
    throw new AppError("CONFLICT", "User is already active.", 409);
  }
  const before = { isActive: user.isActive };
  user.isActive = true;
  user.updatedBy = actor.userId;
  await user.save();

  await auditLogger.log(
    {
      schoolId: null,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "user.reactivate",
      resource: "user",
      resourceId: user._id,
      before,
      after: { isActive: user.isActive },
    },
    actor.meta
  );
  return user;
}

// Grant a role to a user. Idempotent: if the (user, role, school) triple
// already exists, this is a no-op. Validates scope: platform roles must NOT
// carry a schoolId; tenant roles MUST.
export async function grantUserRole(
  userId: Types.ObjectId,
  input: GrantUserRoleInput,
  actor: { userId: Types.ObjectId; meta: RequestMeta }
) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);

  const isPlatformRole = (PLATFORM_ROLES as readonly string[]).includes(
    input.role
  );
  if (isPlatformRole && input.schoolId) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Platform role "${input.role}" must not be scoped to a school.`,
      400
    );
  }
  if (!isPlatformRole && !input.schoolId) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Tenant role "${input.role}" requires a school.`,
      400
    );
  }

  const schoolId = input.schoolId ? new Types.ObjectId(input.schoolId) : null;

  // Make sure the relevant Role doc exists. seedTenantRoles is per-school;
  // platform-role seeds are global.
  if (input.role === "super_admin") await seedSuperAdminRole();
  else if (input.role === "user") await seedUserRole();
  else if (schoolId) {
    const school = await School.findById(schoolId);
    if (!school) throw new AppError("NOT_FOUND", "School not found.", 404);
    await seedTenantRoles(schoolId);
  }

  const roleDoc = await Role.findOne({ key: input.role, schoolId });
  if (!roleDoc) {
    throw new AppError(
      "INTERNAL_ERROR",
      `Role ${input.role} missing after seed.`,
      500
    );
  }

  await UserRole.updateOne(
    { userId: user._id, roleId: roleDoc._id, schoolId },
    { $setOnInsert: { userId: user._id, roleId: roleDoc._id, schoolId } },
    { upsert: true }
  );

  // Promoting to super_admin implies platform flags.
  if (input.role === "super_admin") {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          isActive: true,
          isPlatformUser: true,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
      }
    );
  }

  await auditLogger.log(
    {
      schoolId,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "user.role.grant",
      resource: "user_role",
      resourceId: user._id,
      after: {
        email: user.email,
        role: input.role,
        schoolId: schoolId?.toString() ?? null,
      },
    },
    actor.meta
  );

  return { ok: true as const };
}

// Revoke a specific (user, role, school) membership. Refuses to revoke the
// caller's own super_admin (don't lock yourself out) and refuses to leave
// the platform with zero super_admins (don't brick the platform).
export async function revokeUserRole(
  userId: Types.ObjectId,
  input: RevokeUserRoleInput,
  actor: { userId: Types.ObjectId; meta: RequestMeta }
) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);

  const schoolId = input.schoolId ? new Types.ObjectId(input.schoolId) : null;
  const roleDoc = await Role.findOne({ key: input.role, schoolId });
  if (!roleDoc) {
    throw new AppError("NOT_FOUND", `Role ${input.role} not found.`, 404);
  }

  // Safety: can't revoke your own super_admin.
  if (
    input.role === "super_admin" &&
    user._id.toString() === actor.userId.toString()
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "You can't revoke your own super_admin role.",
      400
    );
  }

  // Safety: don't allow removing the LAST super_admin on the platform.
  if (input.role === "super_admin" && schoolId === null) {
    const remaining = await UserRole.countDocuments({
      roleId: roleDoc._id,
      schoolId: null,
      userId: { $ne: user._id },
    });
    if (remaining === 0) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Refusing to revoke the last super_admin on the platform.",
        400
      );
    }
  }

  const result = await UserRole.deleteOne({
    userId: user._id,
    roleId: roleDoc._id,
    schoolId,
  });

  if (result.deletedCount === 0) {
    throw new AppError("NOT_FOUND", "User does not have that role.", 404);
  }

  await auditLogger.log(
    {
      schoolId,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "user.role.revoke",
      resource: "user_role",
      resourceId: user._id,
      before: {
        email: user.email,
        role: input.role,
        schoolId: schoolId?.toString() ?? null,
      },
    },
    actor.meta
  );

  return { ok: true as const };
}
