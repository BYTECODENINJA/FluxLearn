import { type Types } from "mongoose";
import { loadServerEnv } from "@fluxlearn/config/server";
import { School, User, UserRole, Role } from "@fluxlearn/db";
import type { CreateSchoolBySuperAdminInput } from "@fluxlearn/validation/admin";
import { AppError } from "../../utils/envelope.js";
import { hashPassword } from "../../utils/argon.js";
import { auditLogger } from "../../services/audit.service.js";
import { trySendEmail } from "../../services/email/deliver.js";
import { sendAccountInvite } from "../../services/rbac/account_invite.js";
import { seedTenantRoles } from "../../services/rbac/seed.js";
import { schoolApprovedTemplate } from "../../services/email/templates.js";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

// (super-admin op): direct school creation. Unlike /schools/signup
// this bypasses pending_approval - the school is born "active" with its
// school_admin owner already seeded. If no password is supplied the owner
// gets a set-password invite (services/account-invite.ts).
export async function createSchoolBySuperAdmin(
  input: CreateSchoolBySuperAdminInput,
  actor: { userId: Types.ObjectId; meta: RequestMeta }
) {
  const env = loadServerEnv();
  const existingUser = await User.findOne({
    email: input.owner.email.toLowerCase(),
  });
  if (existingUser) {
    throw new AppError(
      "CONFLICT",
      "An account with this email already exists.",
      409
    );
  }

  const passwordHash = input.owner.password
    ? await hashPassword(input.owner.password)
    : null;

  const ownerUser = await User.create({
    email: input.owner.email.toLowerCase(),
    passwordHash,
    firstName: input.owner.firstName,
    lastName: input.owner.lastName,
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: new Date(),
    createdBy: actor.userId,
    updatedBy: actor.userId,
  });

  const school = await School.create({
    name: input.institutionName,
    type: input.institutionType,
    address: input.address,
    contactEmail: input.contactEmail.toLowerCase(),
    contactPhone: input.contactPhone,
    expectedStudentCount: input.expectedStudentCount,
    status: "active",
    approvedAt: new Date(),
    approvedBy: actor.userId,
    ownerUserId: ownerUser._id,
    locale: input.locale ?? "en-US",
    currency: input.currency ?? "USD",
    createdBy: actor.userId,
    updatedBy: actor.userId,
  });

  await seedTenantRoles(school._id);
  const schoolAdminRole = await Role.findOne({
    key: "school_admin",
    schoolId: school._id,
  });
  if (!schoolAdminRole) {
    throw new AppError(
      "INTERNAL_ERROR",
      "school_admin role missing after seed.",
      500
    );
  }

  await UserRole.create({
    userId: ownerUser._id,
    roleId: schoolAdminRole._id,
    schoolId: school._id,
  });

  // Best-effort: the school and its owner are saved, so an email outage must
  // not turn this into a 500 (a retry would say "already exists").
  const emailed = input.owner.password
    ? await trySendEmail(
        {
          to: ownerUser.email,
          ...schoolApprovedTemplate(
            ownerUser.firstName,
            school.name,
            `${env.APP_URL}/login`
          ),
        },
        "direct school create",
        { userId: ownerUser._id.toString() }
      )
    : await sendAccountInvite({
        user: ownerUser,
        roleLabel: "the school admin",
        schoolId: school._id,
      });

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.create_direct",
      resource: "school",
      resourceId: school._id,
      after: {
        name: school.name,
        status: school.status,
        ownerUserId: ownerUser._id.toString(),
      },
      metadata: { ownerEmail: emailed ? "sent" : "failed" },
    },
    actor.meta
  );

  return { school, owner: ownerUser };
}
