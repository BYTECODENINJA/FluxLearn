import { randomInt } from "node:crypto";
import { type Types } from "mongoose";
import { loadServerEnv } from "@fluxlearn/config/server";
import {
  User,
  UserRole,
  Role,
  RefreshToken,
  SingleUseToken,
  School,
} from "@fluxlearn/db";
import type { RegisterInput } from "@fluxlearn/validation/auth";
import { AppError } from "../../utils/envelope.js";
import { hashPassword, verifyPassword } from "../../utils/argon.js";
import { seedUserRole } from "../../services/rbac/seed.js";
import {
  verifyGoogleIdToken,
  isGoogleSignInEnabled,
} from "../../services/firebase_admin.js";
import {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  generateSingleUseToken,
  hashSingleUseToken,
  ttlToMs,
} from "../../utils/jwt.js";
import { resolveUserPermissions } from "../../services/rbac/resolver.js";
import {
  closedSchoolError,
  schoolStatus,
} from "../../services/school_status.js";
import { auditLogger } from "../../services/audit.service.js";
import { trySendEmail } from "../../services/email/deliver.js";
import { logger } from "../../utils/logger.js";
import {
  emailVerificationTtlMinutes,
  expiresIn,
  passwordResetTtlMinutes,
} from "../../utils/token_ttl.js";
import {
  passwordResetTemplate,
  verifyEmailTemplate,
} from "../../services/email/templates.js";
import {
  markIdentityVerified,
  recordIdentityVerification,
  syncIdentity,
} from "../../services/rbac/identity_store.js";
import type { Role as RoleKey } from "@fluxlearn/types/roles";
import type { AuthProvider } from "@fluxlearn/db";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export async function login(
  email: string,
  password: string,
  meta: RequestMeta
): Promise<{
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: RoleKey;
    schoolId: string | null;
    permissions: string[];
    emailVerifiedAt: Date | null;
    avatarUrl: string | null;
  };
  tokens: AuthTokens;
}> {
  const env = loadServerEnv();
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    "+passwordHash"
  );
  if (!user)
    throw new AppError("UNAUTHENTICATED", "Invalid email or password.", 401);

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Account temporarily locked. Try again later.",
      401
    );
  }
  // A lock that has run out starts a fresh count: the attempts that caused it
  // must not make the next single mistake lock the account again.
  const priorFailures = user.lockedUntil ? 0 : user.failedLoginAttempts;

  if (!user.passwordHash) {
    const providers = user.authProviders.filter(
      (provider) => provider !== "password"
    );
    const label =
      providers.length > 0 ? providers.join(" or ") : "Google or Facebook";
    throw new AppError(
      "UNAUTHENTICATED",
      `This account uses ${label} sign-in. Use that button instead of a password.`,
      401
    );
  }

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    const attempts = priorFailures + 1;
    const lock =
      attempts >= env.LOGIN_LOCKOUT_THRESHOLD
        ? new Date(Date.now() + env.LOGIN_LOCKOUT_MINUTES * 60_000)
        : null;
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: attempts, lockedUntil: lock } }
    );
    throw new AppError("UNAUTHENTICATED", "Invalid email or password.", 401);
  }

  if (!user.isActive) {
    throw await inactiveAccountError(user._id);
  }
  // Email verification disabled in development.
  // if (!user.emailVerifiedAt) {
  //   throw new AppError(
  //     "EMAIL_NOT_VERIFIED",
  //     "Verify your email before logging in. Use the link or the 6-digit code we sent.",
  //     403
  //   );
  // }
  const emailVerificationDisabled =
    process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";
  if (!emailVerificationDisabled && !user.emailVerifiedAt) {
    throw new AppError(
      "EMAIL_NOT_VERIFIED",
      "Verify your email before logging in. Use the link or the 6-digit code we sent.",
      403
    );
  }

  // Open the session in the first school (of the user's memberships) that is
  // active, or the platform context for super admins and visitors. A member
  // of only suspended / unapproved schools is refused.
  let memberships = await UserRole.find({ userId: user._id });
  let schoolId = await sessionSchoolId(user._id, memberships, 403);

  let resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved && !user.isPlatformUser && memberships.length === 0) {
    // Self-heal: a non-platform account with no role assignments at all is
    // almost certainly an orphan from a partial registration or a hand-edited
    // doc. Assign the default platform "user" role so they can reach /welcome
    // and continue from there. Idempotent.
    await ensureDefaultUserRole(user._id);
    memberships = await UserRole.find({ userId: user._id });
    schoolId = await sessionSchoolId(user._id, memberships, 403);
    resolved = await resolveUserPermissions(user._id, schoolId);
  }
  if (!resolved) {
    throw new AppError("FORBIDDEN", "No roles assigned to this user.", 403);
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }
  );

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });
  const refresh = await issueRefreshToken(user._id, meta);

  await auditLogger.log(
    {
      schoolId,
      actorId: user._id,
      actorRoleAtTime: resolved.primaryRole,
      action: "auth.login",
      resource: "user",
      resourceId: user._id,
      after: { lastLoginAt: new Date() },
    },
    meta
  );

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: resolved.primaryRole,
      schoolId: schoolId ? schoolId.toString() : null,
      permissions: Array.from(resolved.permissions),
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl ?? null,
    },
    tokens: { accessToken, refreshToken: refresh.token },
  };
}

export async function logout(
  refreshToken: string | undefined,
  ctx: { userId: Types.ObjectId; meta: RequestMeta }
): Promise<void> {
  if (refreshToken) {
    const hash = hashRefreshToken(refreshToken);
    await RefreshToken.updateOne(
      { tokenHash: hash, userId: ctx.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  await auditLogger.log(
    {
      schoolId: null,
      actorId: ctx.userId,
      actorRoleAtTime: "",
      action: "auth.logout",
      resource: "user",
      resourceId: ctx.userId,
    },
    ctx.meta
  );
}

export async function refresh(
  refreshToken: string | undefined,
  meta: RequestMeta
): Promise<AuthTokens> {
  if (!refreshToken)
    throw new AppError("UNAUTHENTICATED", "Missing refresh token.", 401);
  const hash = hashRefreshToken(refreshToken);
  const existing = await RefreshToken.findOne({ tokenHash: hash });
  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Refresh token invalid or expired.",
      401
    );
  }

  const user = await User.findById(existing.userId);
  if (!user || !user.isActive || user.deletedAt) {
    throw new AppError("INACTIVE_ACCOUNT", "Account is inactive.", 401);
  }

  const memberships = await UserRole.find({ userId: user._id });
  // 401: a session whose school was suspended ends instead of renewing.
  const schoolId = await sessionSchoolId(user._id, memberships, 401);

  const resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved) throw new AppError("FORBIDDEN", "No roles assigned.", 403);

  const newRefresh = generateRefreshToken();
  const env = loadServerEnv();
  await RefreshToken.updateOne(
    { _id: existing._id },
    {
      $set: {
        revokedAt: new Date(),
        replacedByTokenHash: newRefresh.hash,
      },
    }
  );
  await RefreshToken.create({
    userId: user._id,
    tokenHash: newRefresh.hash,
    ip: meta.ip,
    userAgent: meta.userAgent,
    expiresAt: new Date(Date.now() + ttlToMs(env.JWT_REFRESH_TTL)),
  });

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });

  return { accessToken, refreshToken: newRefresh.token };
}

export async function me(
  userId: Types.ObjectId,
  schoolId: Types.ObjectId | null
) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
  const resolved = await resolveUserPermissions(userId, schoolId);
  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: resolved?.primaryRole ?? null,
    schoolId: schoolId ? schoolId.toString() : null,
    permissions: resolved ? Array.from(resolved.permissions) : [],
    emailVerifiedAt: user.emailVerifiedAt,
    avatarUrl: user.avatarUrl ?? null,
  };
}

export async function forgotPassword(
  email: string,
  meta: RequestMeta
): Promise<void> {
  const env = loadServerEnv();
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return; // Don't leak existence.

  const { token, hash } = generateSingleUseToken();
  await SingleUseToken.create({
    userId: user._id,
    purpose: "password_reset",
    tokenHash: hash,
    expiresAt: expiresIn(passwordResetTtlMinutes()),
  });

  const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const tpl = passwordResetTemplate(user.firstName, link);
  // Best-effort: a failed send must not change the reply. A 500 here (and a
  // 202 for unknown addresses) would tell a caller which emails have accounts.
  const sent = await trySendEmail(
    { to: user.email, ...tpl },
    "forgot password",
    {
      userId: user._id.toString(),
    }
  );

  await auditLogger.log(
    {
      schoolId: null,
      actorId: user._id,
      actorRoleAtTime: "",
      action: "auth.password_reset.request",
      resource: "user",
      resourceId: user._id,
      metadata: { email: sent ? "sent" : "failed" },
    },
    meta
  );
}

export async function resetPassword(
  token: string,
  newPassword: string,
  meta: RequestMeta
): Promise<void> {
  const hash = hashSingleUseToken(token);
  const record = await SingleUseToken.findOne({
    purpose: "password_reset",
    tokenHash: hash,
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid or expired reset token.",
      400
    );
  }
  const passwordHash = await hashPassword(newPassword);
  await User.updateOne(
    { _id: record.userId },
    {
      $set: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        emailVerifiedAt: new Date(),
      },
      // an OAuth-only account that sets a password gains password sign-in.
      $addToSet: { authProviders: "password" },
    }
  );
  await markIdentityVerified(record.userId.toString());
  await SingleUseToken.updateOne(
    { _id: record._id },
    { $set: { consumedAt: new Date() } }
  );

  // Revoke all refresh tokens - force re-login on every device.
  await RefreshToken.updateMany(
    { userId: record.userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  await auditLogger.log(
    {
      schoolId: null,
      actorId: record.userId,
      actorRoleAtTime: "",
      action: "auth.password_reset.complete",
      resource: "user",
      resourceId: record.userId,
    },
    meta
  );
}

/**
 * Issues a fresh verification link + code and emails them. Returns whether the
 * email went out; a delivery failure is logged, not thrown, because every
 * caller has already saved its change (signup, register) or must answer the
 * same way either way (signed-out resend). The signed-in resend turns `false`
 * into a clear error.
 */
export async function sendVerificationEmail(
  userId: Types.ObjectId
): Promise<boolean> {
  const env = loadServerEnv();
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
  if (user.emailVerifiedAt) return true;

  const { token, hash } = generateSingleUseToken();
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codeHash = hashSingleUseToken(code);
  const expiresAt = expiresIn(emailVerificationTtlMinutes());
  await SingleUseToken.create({
    userId: user._id,
    purpose: "email_verification",
    tokenHash: hash,
    payload: { codeHash },
    expiresAt,
  });
  await recordIdentityVerification(
    user._id.toString(),
    hash,
    codeHash,
    expiresAt
  );
  const link = `${env.APP_URL}/verify?token=${encodeURIComponent(token)}`;
  const tpl = verifyEmailTemplate(user.firstName, link, code);
  return trySendEmail({ to: user.email, ...tpl }, "verification email", {
    userId: user._id.toString(),
  });
}

export async function verifyEmail(
  token: string,
  meta: RequestMeta
): Promise<void> {
  const hash = hashSingleUseToken(token);
  const record = await SingleUseToken.findOne({
    purpose: "email_verification",
    tokenHash: hash,
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid or expired verification link.",
      400
    );
  }

  await User.updateOne(
    { _id: record.userId },
    { $set: { emailVerifiedAt: new Date() } }
  );
  await SingleUseToken.updateOne(
    { _id: record._id },
    { $set: { consumedAt: new Date() } }
  );
  await markIdentityVerified(record.userId.toString());
  await auditLogger.log(
    {
      schoolId: null,
      actorId: record.userId,
      actorRoleAtTime: "",
      action: "auth.email.verified",
      resource: "user",
      resourceId: record.userId,
    },
    meta
  );
}

export async function register(
  input: RegisterInput,
  meta: RequestMeta
): Promise<{ id: string; email: string }> {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new AppError(
      "CONFLICT",
      "An account with this email already exists.",
      409
    );
  }

  // The `user` role is platform-level (schoolId: null) and seeded at boot, but
  // be defensive in case this is the first call before the boot job ran.
  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole)
    throw new AppError("INTERNAL_ERROR", "user role missing after seed.", 500);

  const passwordHash = await hashPassword(input.password);
  // Email verification disabled in development.
  const emailVerificationDisabled =
    process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";
  const devEmailVerifiedAt = emailVerificationDisabled ? new Date() : null;
  const created = await User.create({
    email: input.email.toLowerCase(),
    passwordHash,
    firstName: input.firstName,
    lastName: input.lastName,
    isActive: true,
    isPlatformUser: false,
    // emailVerifiedAt: null,
    emailVerifiedAt: devEmailVerifiedAt,
  });

  await UserRole.create({
    userId: created._id,
    roleId: userRole._id,
    schoolId: null,
  });
  await syncIdentity({
    mongoUserId: created._id.toString(),
    email: created.email,
    // emailVerifiedAt: null,
    emailVerifiedAt: devEmailVerifiedAt,
    passwordHash,
    firstName: created.firstName,
    lastName: created.lastName,
    avatarUrl: null,
  });

  await auditLogger.log(
    {
      schoolId: null,
      actorId: created._id,
      actorRoleAtTime: "user",
      action: "auth.register",
      resource: "user",
      resourceId: created._id,
      after: {
        email: created.email,
        firstName: created.firstName,
        lastName: created.lastName,
      },
    },
    meta
  );

  // Email send is best-effort: a transient provider failure must NOT roll back
  // the account (would leave a confused user with a created account they can't
  // recover via "email taken"). User can resend from /welcome later. A failed
  // send is logged by sendVerificationEmail; this catches a failed token write.
  try {
    await sendVerificationEmail(created._id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(
      { email: created.email, err: message },
      "[auth.register] verification email failed (user account still created)"
    );
  }

  return { id: created._id.toString(), email: created.email };
}

// Signed-out resend (POST /auth/verify-email/resend with { email }). Silent
// for unknown, deleted, closed or already-verified accounts so the reply never
// tells a caller whether an address is registered. One email per address per
// minute on top of the per-IP auth rate limit, so the endpoint can't be used
// to flood someone's inbox.
const RESEND_COOLDOWN_MS = 60_000;

export async function resendVerificationByEmail(
  email: string,
  meta: RequestMeta
): Promise<void> {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || user.emailVerifiedAt || !user.isActive) return;
  const recent = await SingleUseToken.findOne({
    userId: user._id,
    purpose: "email_verification",
    createdAt: { $gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
  });
  if (recent) return;
  await sendVerificationEmail(user._id);
  await auditLogger.log(
    {
      schoolId: null,
      actorId: user._id,
      actorRoleAtTime: "",
      action: "auth.email.verification_resent",
      resource: "user",
      resourceId: user._id,
    },
    meta
  );
}

const PENDING_OWNER_MESSAGE =
  "Your school's application is waiting for approval. You'll get an email when it's approved.";

/**
 * INACTIVE_ACCOUNT for a closed account. The owner of a school that is still
 * pending approval is inactive until a super admin approves it, so
 * they're told that instead of a bare "not active". Suspended and rejected
 * schools keep their own wording (closedSchoolError; a rejected owner's
 * account is soft-deleted and never gets this far).
 */
async function inactiveAccountError(userId: Types.ObjectId): Promise<AppError> {
  const pending = await School.exists({
    ownerUserId: userId,
    status: "pending_approval",
  });
  return new AppError(
    "INACTIVE_ACCOUNT",
    pending ? PENDING_OWNER_MESSAGE : "Account is not active.",
    403
  );
}

/**
 * The school a new session opens in: the first of the user's memberships
 * whose school is active. Someone whose only schools are suspended, pending
 * or rejected is refused with INACTIVE_ACCOUNT naming the reason - except a
 * super admin, who falls back to the platform context. No membership at all
 * (visitor, super admin) -> null.
 */
async function sessionSchoolId(
  userId: Types.ObjectId,
  memberships: readonly { schoolId: Types.ObjectId | null }[],
  httpStatus: 401 | 403
): Promise<Types.ObjectId | null> {
  const schoolIds = memberships.flatMap((m) =>
    m.schoolId ? [m.schoolId] : []
  );
  if (schoolIds.length === 0) return null;
  const statuses = await Promise.all(schoolIds.map((id) => schoolStatus(id)));
  const open = statuses.findIndex((status) => status === "active");
  if (open >= 0) return schoolIds[open]!;
  if (memberships.some((m) => !m.schoolId)) {
    const platform = await resolveUserPermissions(userId, null);
    if (platform?.primaryRole === "super_admin") return null;
  }
  throw (
    closedSchoolError(statuses[0] ?? null, httpStatus) ??
    new AppError("INACTIVE_ACCOUNT", "This school is not open.", httpStatus)
  );
}

// Idempotently assign the default platform "user" role to a userId. Safe to
// call from anywhere; used by login as a self-heal for orphan accounts.
async function ensureDefaultUserRole(userId: Types.ObjectId): Promise<void> {
  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole) return;
  await UserRole.updateOne(
    { userId, roleId: userRole._id, schoolId: null },
    { $setOnInsert: { userId, roleId: userRole._id, schoolId: null } },
    { upsert: true }
  );
}

async function issueRefreshToken(
  userId: Types.ObjectId,
  meta: RequestMeta
): Promise<{ token: string }> {
  const env = loadServerEnv();
  const { token, hash } = generateRefreshToken();
  await RefreshToken.create({
    userId,
    tokenHash: hash,
    ip: meta.ip,
    userAgent: meta.userAgent,
    expiresAt: new Date(Date.now() + ttlToMs(env.JWT_REFRESH_TTL)),
  });
  return { token };
}

// federated identity via Google. The browser obtained a Firebase
// ID token via signInWithPopup(GoogleAuthProvider); we verify it, find-or-
// create the matching User, and issue the same cookies as a password login.
export async function googleSignIn(
  idToken: string,
  meta: RequestMeta
): Promise<{
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: RoleKey;
    schoolId: string | null;
    permissions: string[];
    emailVerifiedAt: Date | null;
    avatarUrl: string | null;
    isNewUser: boolean;
  };
  tokens: AuthTokens;
}> {
  if (!isGoogleSignInEnabled()) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Google sign-in is not configured.",
      503
    );
  }

  const identity = await verifyGoogleIdToken(idToken);

  // Try by googleId first (already-linked account), then by email.
  let user = await User.findOne({ googleId: identity.uid });
  let isNewUser = false;
  if (!user) {
    user = await User.findOne({ email: identity.email });
  }
  // Seed the platform user role defensively, as register() does, so first-
  // ever Google sign-in works before any password user has been created.
  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole)
    throw new AppError("INTERNAL_ERROR", "user role missing after seed.", 500);
  if (!user) {
    isNewUser = true;
    const { firstName, lastName } = splitFullName(
      identity.name,
      identity.email
    );
    user = await User.create({
      email: identity.email,
      passwordHash: null,
      authProviders: ["google"],
      googleId: identity.uid,
      firstName,
      lastName,
      avatarUrl: identity.picture,
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await UserRole.create({
      userId: user._id,
      roleId: userRole._id,
      schoolId: null,
    });
    await auditLogger.log(
      {
        schoolId: null,
        actorId: user._id,
        actorRoleAtTime: "user",
        action: "auth.google.register",
        resource: "user",
        resourceId: user._id,
        after: {
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          provider: "google",
        },
      },
      meta
    );
  } else {
    // An existing account keeps its own active flag: a provider sign-in must
    // never re-open an account an admin closed or one still awaiting approval.
    if (!user.isActive) {
      throw await inactiveAccountError(user._id);
    }
    // Existing user - link Google if not already linked. We never overwrite
    // an existing password account; we add "google" to authProviders.
    const updates: Record<string, unknown> = {};
    if (!user.googleId) updates.googleId = identity.uid;
    if (!user.authProviders.includes("google")) {
      updates.authProviders = [...user.authProviders, "google"];
    }
    if (!user.emailVerifiedAt) updates.emailVerifiedAt = new Date();
    if (!user.avatarUrl && identity.picture)
      updates.avatarUrl = identity.picture;
    if (Object.keys(updates).length > 0) {
      await User.updateOne({ _id: user._id }, { $set: updates });
      // refresh the in-memory copy for downstream use.
      user = (await User.findById(user._id))!;
    }
  }

  if (!user.isActive) {
    throw await inactiveAccountError(user._id);
  }

  // Active tenant resolution mirrors login().
  const memberships = await UserRole.find({ userId: user._id });
  const schoolId = await sessionSchoolId(user._id, memberships, 403);

  const resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved) {
    throw new AppError("FORBIDDEN", "No roles assigned to this user.", 403);
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }
  );

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });
  const refresh = await issueRefreshToken(user._id, meta);

  await auditLogger.log(
    {
      schoolId,
      actorId: user._id,
      actorRoleAtTime: resolved.primaryRole,
      action: "auth.google.login",
      resource: "user",
      resourceId: user._id,
      after: { lastLoginAt: new Date(), provider: "google" },
    },
    meta
  );

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: resolved.primaryRole,
      schoolId: schoolId ? schoolId.toString() : null,
      permissions: Array.from(resolved.permissions),
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl ?? null,
      isNewUser,
    },
    tokens: { accessToken, refreshToken: refresh.token },
  };
}

export interface OAuthProfile {
  provider: "google" | "facebook";
  providerAccountId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

/** Find-or-create from a provider that has already verified the email address. */
export async function signInWithOAuthProfile(
  profile: OAuthProfile,
  meta: RequestMeta
): Promise<{
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: RoleKey;
    schoolId: string | null;
    permissions: string[];
    emailVerifiedAt: Date | null;
    avatarUrl: string | null;
    isNewUser: boolean;
  };
  tokens: AuthTokens;
}> {
  const email = profile.email.toLowerCase();
  const idField = profile.provider === "google" ? "googleId" : "facebookId";
  let user = await User.findOne({ [idField]: profile.providerAccountId });
  let isNewUser = false;
  if (!user) user = await User.findOne({ email });

  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole)
    throw new AppError("INTERNAL_ERROR", "user role missing after seed.", 500);

  if (!user) {
    isNewUser = true;
    user = await User.create({
      email,
      passwordHash: null,
      authProviders: [profile.provider] satisfies AuthProvider[],
      googleId:
        profile.provider === "google" ? profile.providerAccountId : null,
      facebookId:
        profile.provider === "facebook" ? profile.providerAccountId : null,
      firstName: profile.firstName,
      lastName: profile.lastName,
      avatarUrl: profile.avatarUrl,
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await UserRole.create({
      userId: user._id,
      roleId: userRole._id,
      schoolId: null,
    });
  } else {
    // Only new accounts are created active; an inactive one stays closed.
    if (!user.isActive) throw await inactiveAccountError(user._id);
    const updates: Record<string, unknown> = {};
    if (!user[idField]) updates[idField] = profile.providerAccountId;
    if (!user.authProviders.includes(profile.provider)) {
      updates.authProviders = [...user.authProviders, profile.provider];
    }
    if (!user.emailVerifiedAt) updates.emailVerifiedAt = new Date();
    if (!user.avatarUrl && profile.avatarUrl)
      updates.avatarUrl = profile.avatarUrl;
    if (Object.keys(updates).length > 0) {
      await User.updateOne({ _id: user._id }, { $set: updates });
      user = await User.findById(user._id);
    }
  }

  if (!user)
    throw new AppError("INTERNAL_ERROR", "Could not save the account.", 500);
  if (!user.isActive) throw await inactiveAccountError(user._id);

  const memberships = await UserRole.find({ userId: user._id });
  if (memberships.length === 0) {
    await UserRole.create({
      userId: user._id,
      roleId: userRole._id,
      schoolId: null,
    });
  }
  const refreshed = await UserRole.find({ userId: user._id });
  const schoolId = await sessionSchoolId(user._id, refreshed, 403);
  const resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved)
    throw new AppError("FORBIDDEN", "No roles assigned to this user.", 403);

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }
  );
  await syncIdentity({
    mongoUserId: user._id.toString(),
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
    passwordHash: null,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    provider: profile.provider,
    providerAccountId: profile.providerAccountId,
  });

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });
  const refresh = await issueRefreshToken(user._id, meta);
  await auditLogger.log(
    {
      schoolId,
      actorId: user._id,
      actorRoleAtTime: resolved.primaryRole,
      action: isNewUser
        ? `auth.${profile.provider}.register`
        : `auth.${profile.provider}.login`,
      resource: "user",
      resourceId: user._id,
      after: { provider: profile.provider },
    },
    meta
  );

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: resolved.primaryRole,
      schoolId: schoolId ? schoolId.toString() : null,
      permissions: Array.from(resolved.permissions),
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl ?? null,
      isNewUser,
    },
    tokens: { accessToken, refreshToken: refresh.token },
  };
}

export async function verifyEmailCode(
  email: string,
  code: string,
  meta: RequestMeta
): Promise<void> {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || user.emailVerifiedAt) {
    if (user?.emailVerifiedAt) return;
    throw new AppError("VALIDATION_ERROR", "Invalid or expired code.", 400);
  }
  const records = await SingleUseToken.find({
    userId: user._id,
    purpose: "email_verification",
    consumedAt: null,
  });
  const codeHash = hashSingleUseToken(code);
  const match = records.find(
    (record) =>
      record.payload?.codeHash === codeHash && record.expiresAt > new Date()
  );
  if (!match) {
    throw new AppError("VALIDATION_ERROR", "Invalid or expired code.", 400);
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { emailVerifiedAt: new Date() } }
  );
  await SingleUseToken.updateOne(
    { _id: match._id },
    { $set: { consumedAt: new Date() } }
  );
  await markIdentityVerified(user._id.toString());
  await auditLogger.log(
    {
      schoolId: null,
      actorId: user._id,
      actorRoleAtTime: "",
      action: "auth.email.verified",
      resource: "user",
      resourceId: user._id,
    },
    meta
  );
}

export function splitFullName(
  fullName: string | null,
  email: string
): { firstName: string; lastName: string } {
  if (fullName && fullName.trim().length > 0) {
    const parts = fullName.trim().split(/\s+/);
    const first = parts[0]!;
    const rest = parts.slice(1).join(" ");
    // Mongoose's required: true on a String path passes empty strings, but
    // downstream UI shows "" as awkward initials. Mirror the first name when
    // the user supplied only one token (e.g. "Madonna").
    return { firstName: first, lastName: rest.length > 0 ? rest : first };
  }
  const local = email.split("@")[0] ?? "User";
  return { firstName: local, lastName: local };
}
