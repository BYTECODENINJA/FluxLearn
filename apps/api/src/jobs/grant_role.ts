// One-shot CLI to grant a role to an existing user. Idempotent.
//
//   pnpm --filter @fluxlearn/api run grant-role -- --email user@x.com --role super_admin
//   pnpm --filter @fluxlearn/api run grant-role -- --email a@x.com --role school_admin --school-id 65f1...c8
//
// Platform roles (super_admin, user): omit --school-id.
// Tenant roles (school_admin, principal, teacher, etc.): --school-id required.
//
// Does NOT touch the user's password. Does NOT create the user - fails if no
// account exists for that email. To make the user a platform admin, also flips
// isActive=true and isPlatformUser=true.

import "../load-env.js"; // must stay first: loads env files before other modules read them

import { Types } from "mongoose";
import { loadServerEnv } from "@fluxlearn/config/server";
import {
  connectDb,
  disconnectDb,
  User,
  Role,
  UserRole,
  School,
} from "@fluxlearn/db";
import {
  ROLES,
  PLATFORM_ROLES,
  type Role as RoleKey,
} from "@fluxlearn/types/roles";
import { logger } from "../utils/logger.js";
import {
  seedPermissions,
  seedSuperAdminRole,
  seedUserRole,
  seedTenantRoles,
} from "../services/rbac/seed.js";
import { auditLogger } from "../services/audit.service.js";

interface CliArgs {
  email: string;
  role: RoleKey;
  schoolId: string | null;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  const get = (flag: string): string | null => {
    const i = args.indexOf(flag);
    if (i === -1) return null;
    const v = args[i + 1];
    if (!v || v.startsWith("--")) throw new Error(`Missing value for ${flag}`);
    return v;
  };

  const email = get("--email");
  const role = get("--role");
  const schoolId = get("--school-id");

  if (!email) throw new Error("--email is required");
  if (!role) throw new Error("--role is required");
  if (!(ROLES as readonly string[]).includes(role)) {
    throw new Error(`--role must be one of: ${ROLES.join(", ")}`);
  }

  const isPlatformRole = (PLATFORM_ROLES as readonly string[]).includes(role);
  if (isPlatformRole && schoolId) {
    throw new Error(
      `Platform role "${role}" must NOT be paired with --school-id.`
    );
  }
  if (!isPlatformRole && !schoolId) {
    throw new Error(`Tenant role "${role}" requires --school-id.`);
  }

  return { email, role: role as RoleKey, schoolId };
}

async function main(): Promise<void> {
  const { email, role, schoolId: schoolIdStr } = parseArgs();

  const env = loadServerEnv();
  await connectDb(env.MONGODB_URI);

  // Make sure permissions + the relevant role doc exist before we wire up the
  // membership. Cheap, idempotent.
  await seedPermissions();
  if (role === "super_admin") await seedSuperAdminRole();
  else if (role === "user") await seedUserRole();

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new Error(`No user with email ${email}. Sign up that account first.`);
  }

  let schoolId: Types.ObjectId | null = null;
  if (schoolIdStr) {
    if (!/^[0-9a-fA-F]{24}$/u.test(schoolIdStr)) {
      throw new Error(
        `--school-id must be a 24-char hex ObjectId, got: ${schoolIdStr}`
      );
    }
    schoolId = new Types.ObjectId(schoolIdStr);
    const school = await School.findById(schoolId);
    if (!school) throw new Error(`No school with id ${schoolIdStr}.`);
    // Tenant roles are seeded per school; make sure they exist for this one.
    await seedTenantRoles(schoolId);
  }

  const roleDoc = await Role.findOne({ key: role, schoolId });
  if (!roleDoc) {
    throw new Error(
      `Role ${role} (schoolId=${schoolId?.toString() ?? "null"}) not found after seed.`
    );
  }

  await UserRole.updateOne(
    { userId: user._id, roleId: roleDoc._id, schoolId },
    { $setOnInsert: { userId: user._id, roleId: roleDoc._id, schoolId } },
    { upsert: true }
  );

  if (role === "super_admin") {
    await User.updateOne(
      { _id: user._id },
      { $set: { isActive: true, isPlatformUser: true } }
    );
  }

  await auditLogger.log(
    {
      schoolId,
      actorId: null,
      actorRoleAtTime: "system",
      action: "user_role.grant",
      resource: "user_role",
      resourceId: user._id,
      after: {
        email: user.email,
        role,
        schoolId: schoolId?.toString() ?? null,
      },
      metadata: { source: "grant-role-cli" },
    },
    { ip: null, userAgent: "grant-role-cli", requestId: "cli" }
  );

  logger.info(
    {
      email: user.email,
      role,
      schoolId: schoolId?.toString() ?? null,
    },
    "role granted"
  );
  await disconnectDb();
}

main().catch((err: unknown) => {
  logger.fatal(
    { err: err instanceof Error ? err.message : err },
    "grant-role failed"
  );
  process.exit(1);
});
