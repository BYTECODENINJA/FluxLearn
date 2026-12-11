import { z } from "zod";
import { INSTITUTION_TYPES, ROLES, TENANT_ROLES } from "@fluxlearn/types/roles";
import {
  email,
  phone,
  strongPassword,
  objectId,
  paginationQuery,
} from "./common.js";

export const objectIdParam = z.object({ id: objectId });

export const rejectSchoolSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type RejectSchoolInput = z.infer<typeof rejectSchoolSchema>;

export const initiateAdminTransferSchema = z
  .object({
    targetEmail: email,
  })
  .strict();
export type InitiateAdminTransferInput = z.infer<
  typeof initiateAdminTransferSchema
>;

export const acceptAdminTransferSchema = z
  .object({
    token: z.string().min(1),
  })
  .strict();
export type AcceptAdminTransferInput = z.infer<
  typeof acceptAdminTransferSchema
>;

// super admin moves ownership without the current admin.
export const forceAdminTransferSchema = z
  .object({
    targetEmail: email,
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type ForceAdminTransferInput = z.infer<typeof forceAdminTransferSchema>;

export const suspendSchoolSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type SuspendSchoolInput = z.infer<typeof suspendSchoolSchema>;

// Super-admin direct-create school: bypasses apply/approve. Creates an
// already-active school AND a school_admin owner account in one shot.
// Optional initial password - if omitted, a random one is generated and the
// owner is required to reset it via the standard /forgot-password flow.
export const createSchoolBySuperAdminSchema = z
  .object({
    institutionName: z.string().trim().min(2).max(120),
    institutionType: z.enum(INSTITUTION_TYPES),
    address: z.string().trim().min(2).max(240),
    contactEmail: email,
    contactPhone: phone,
    expectedStudentCount: z.coerce.number().int().nonnegative().max(1_000_000),
    locale: z.string().trim().min(2).max(10).optional(),
    currency: z.string().trim().min(3).max(8).optional(),
    owner: z
      .object({
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        email,
        password: strongPassword.optional(),
      })
      .strict(),
  })
  .strict();
export type CreateSchoolBySuperAdminInput = z.infer<
  typeof createSchoolBySuperAdminSchema
>;

// Invite a new platform user (super_admin). Email-only - a single-use invite
// link is generated and emailed; the recipient sets their own password.
export const invitePlatformUserSchema = z
  .object({
    email,
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
  })
  .strict();
export type InvitePlatformUserInput = z.infer<typeof invitePlatformUserSchema>;

// User directory filter (super-admin only).
export const listUsersQuerySchema = z
  .object({
    scope: z.enum(["platform", "all"]).default("all"),
    status: z.enum(["active", "inactive", "all"]).default("all"),
    schoolId: objectId.optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();
export type ListUsersQueryInput = z.infer<typeof listUsersQuerySchema>;

// System settings - one document per category. Each schema validates the
// payload for PATCH /platform/settings/<category>.
export const systemSettingBrandingSchema = z
  .object({
    platformName: z.string().trim().min(1).max(80),
    supportEmail: email,
    logoUrl: z.string().trim().url().max(500).optional().nullable(),
  })
  .strict();
export type SystemSettingBrandingInput = z.infer<
  typeof systemSettingBrandingSchema
>;

export const systemSettingLocaleSchema = z
  .object({
    defaultLocale: z.string().trim().min(2).max(10),
    defaultCurrency: z.string().trim().min(3).max(8),
  })
  .strict();
export type SystemSettingLocaleInput = z.infer<
  typeof systemSettingLocaleSchema
>;

export const SYSTEM_EMAIL_TEMPLATE_KEYS = [
  "invite",
  "welcome",
  "password_reset",
  "verify_email",
] as const;
export type SystemEmailTemplateKey =
  (typeof SYSTEM_EMAIL_TEMPLATE_KEYS)[number];

export const systemSettingEmailTemplatesSchema = z
  .object({
    templates: z.array(
      z
        .object({
          key: z.enum(SYSTEM_EMAIL_TEMPLATE_KEYS),
          subject: z.string().trim().min(1).max(200),
          body: z.string().trim().min(1).max(20_000),
        })
        .strict()
    ),
  })
  .strict();
export type SystemSettingEmailTemplatesInput = z.infer<
  typeof systemSettingEmailTemplatesSchema
>;

export const SYSTEM_FEATURE_FLAG_KEYS = [
  "googleSignIn",
  "selfServiceSignup",
  "schoolDirectCreate",
] as const;
export type SystemFeatureFlagKey = (typeof SYSTEM_FEATURE_FLAG_KEYS)[number];

export const systemSettingFeatureFlagsSchema = z
  .object({
    // Partial: a stored settings doc may not list every flag yet (Zod 4 records with enum keys are exhaustive).
    flags: z.partialRecord(z.enum(SYSTEM_FEATURE_FLAG_KEYS), z.boolean()),
  })
  .strict();
export type SystemSettingFeatureFlagsInput = z.infer<
  typeof systemSettingFeatureFlagsSchema
>;

export const settingCategoryParam = z.object({
  category: z.enum(["branding", "locale", "email_templates", "feature_flags"]),
});

export const suspendUserSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .strict();
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;

// Grant a role to a user. Platform roles (super_admin, user) must NOT carry
// a schoolId; tenant roles (school_admin, teacher, etc.) MUST.
export const grantUserRoleSchema = z
  .object({
    role: z.enum(ROLES),
    schoolId: objectId.nullable().optional(),
  })
  .strict();
export type GrantUserRoleInput = z.infer<typeof grantUserRoleSchema>;

// Revoke is the inverse - same shape, just identifies which membership row.
export const revokeUserRoleSchema = z
  .object({
    role: z.enum(ROLES),
    schoolId: objectId.nullable().optional(),
  })
  .strict();
export type RevokeUserRoleInput = z.infer<typeof revokeUserRoleSchema>;

// --- Announcements (notification:send:tenant) -----------------------------
export const ANNOUNCEMENT_AUDIENCES = [
  "school_admin",
  "principal",
  "vice_principal",
  "teacher",
  "accountant",
  "staff",
  "parent",
  "student",
] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const announceSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(2000),
    audience: z
      .array(z.enum(ANNOUNCEMENT_AUDIENCES))
      .min(1)
      .max(ANNOUNCEMENT_AUDIENCES.length),
    sendEmail: z.boolean().default(false),
  })
  .strict();
export type AnnounceInput = z.infer<typeof announceSchema>;

// --- School members & roles (user:assign_role:tenant) ---------------------
// Roles a school admin may grant inside their own school. school_admin moves
// only through admin transfer; teacher / student / parent / staff come from
// the people records.
export const TENANT_ASSIGNABLE_ROLES = [
  "principal",
  "vice_principal",
  "accountant",
] as const;
export type TenantAssignableRole = (typeof TENANT_ASSIGNABLE_ROLES)[number];

export const memberRoleSchema = z
  .object({ role: z.enum(TENANT_ASSIGNABLE_ROLES) })
  .strict();
export type MemberRoleInput = z.infer<typeof memberRoleSchema>;

export const listMembersQuery = paginationQuery.extend({
  q: z.string().trim().max(80).optional(),
  role: z.enum(TENANT_ROLES).optional(),
});
export type ListMembersQuery = z.infer<typeof listMembersQuery>;
