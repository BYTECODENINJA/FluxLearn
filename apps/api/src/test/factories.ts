import { Types } from "mongoose";
import { School, User, UserRole, Role } from "@fluxlearn/db";
import { hashPassword } from "../utils/argon.js";
import {
  seedPermissions,
  seedSuperAdminRole,
  seedUserRole,
  seedTenantRoles,
} from "../services/rbac/seed.js";

export async function ensureBaseSeed(): Promise<void> {
  await seedPermissions();
  await seedSuperAdminRole();
  await seedUserRole();
}

export async function makeSuperAdmin(
  email = "super@fluxlearn.test",
  password = "Secret123!"
) {
  await ensureBaseSeed();
  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    firstName: "Super",
    lastName: "Admin",
    isActive: true,
    isPlatformUser: true,
    emailVerifiedAt: new Date(),
  });
  const role = await Role.findOne({ key: "super_admin", schoolId: null });
  if (!role) throw new Error("super_admin role missing");
  await UserRole.create({ userId: user._id, roleId: role._id, schoolId: null });
  return { user, password };
}

export async function makeActiveSchool(opts: {
  name: string;
  adminEmail: string;
  adminPassword?: string;
}) {
  // Tenant role seeding looks up permission docs by key - make sure the
  // platform permissions exist before wiring them onto school_admin.
  await ensureBaseSeed();
  const adminPassword = opts.adminPassword ?? "Secret123!";
  const admin = await User.create({
    email: opts.adminEmail,
    passwordHash: await hashPassword(adminPassword),
    firstName: "School",
    lastName: "Admin",
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: new Date(),
  });
  const school = await School.create({
    name: opts.name,
    type: "school",
    address: "123 Test St",
    contactEmail: opts.adminEmail,
    contactPhone: "+1 555 0100",
    expectedStudentCount: 100,
    status: "active",
    ownerUserId: admin._id,
    approvedAt: new Date(),
    locale: "en-US",
    currency: "USD",
  });
  await seedTenantRoles(school._id);
  const schoolAdminRole = await Role.findOne({
    key: "school_admin",
    schoolId: school._id,
  });
  if (!schoolAdminRole) throw new Error("school_admin role missing");
  await UserRole.create({
    userId: admin._id,
    roleId: schoolAdminRole._id,
    schoolId: school._id,
  });

  return { school, admin, adminPassword };
}

export function freshObjectId(): Types.ObjectId {
  return new Types.ObjectId();
}

/** A signed-in-able member of `schoolId` holding one tenant role. */
export async function makeMember(opts: {
  schoolId: Types.ObjectId;
  role:
    | "principal"
    | "vice_principal"
    | "teacher"
    | "accountant"
    | "student"
    | "parent"
    | "staff";
  email: string;
  password?: string;
  firstName?: string;
}) {
  const password = opts.password ?? "Secret123!";
  const user = await User.create({
    email: opts.email,
    passwordHash: await hashPassword(password),
    firstName: opts.firstName ?? opts.role,
    lastName: "Member",
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: new Date(),
  });
  const role = await Role.findOne({ key: opts.role, schoolId: opts.schoolId });
  if (!role) throw new Error(`${opts.role} role missing`);
  await UserRole.create({
    userId: user._id,
    roleId: role._id,
    schoolId: opts.schoolId,
  });
  return { user, password };
}
