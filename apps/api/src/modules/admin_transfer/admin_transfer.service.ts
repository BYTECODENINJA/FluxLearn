import { Types } from "mongoose";
import { School, User, UserRole, Role, SingleUseToken } from "@fluxlearn/db";
import { loadServerEnv } from "@fluxlearn/config/server";
import { AppError } from "../../utils/envelope.js";
import { generateSingleUseToken, hashSingleUseToken } from "../../utils/jwt.js";
import { auditLogger } from "../../services/audit.service.js";
import { trySendEmail } from "../../services/email/deliver.js";
import { adminTransferTtlMinutes, expiresIn } from "../../utils/token_ttl.js";
import { adminTransferTemplate } from "../../services/email/templates.js";
import { syncUserRoleKeys } from "../../services/rbac/sync_role_key.js";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

export async function initiate(
  initiator: {
    userId: Types.ObjectId;
    schoolId: Types.ObjectId;
    meta: RequestMeta;
  },
  targetEmail: string
): Promise<void> {
  const env = loadServerEnv();
  const school = await School.findById(initiator.schoolId);
  if (!school || school.status !== "active") {
    throw new AppError("NOT_FOUND", "Active school not found.", 404);
  }
  if (!school.ownerUserId?.equals(initiator.userId)) {
    throw new AppError(
      "FORBIDDEN",
      "Only the current school admin can initiate a transfer.",
      403
    );
  }

  const target = await User.findOne({ email: targetEmail.toLowerCase() });
  if (!target || target.deletedAt) {
    throw new AppError(
      "NOT_FOUND",
      "Target user does not exist on this school.",
      404
    );
  }
  // Target must already belong to this tenant.
  const targetMembership = await UserRole.findOne({
    userId: target._id,
    schoolId: school._id,
  });
  if (!targetMembership) {
    throw new AppError(
      "FORBIDDEN",
      "Target user is not a member of this school.",
      403
    );
  }

  const { token, hash } = generateSingleUseToken();
  const transfer = await SingleUseToken.create({
    userId: target._id,
    purpose: "admin_transfer",
    tokenHash: hash,
    payload: {
      schoolId: school._id.toString(),
      fromUserId: initiator.userId.toString(),
      toUserId: target._id.toString(),
    },
    expiresAt: expiresIn(adminTransferTtlMinutes()),
  });

  const link = `${env.APP_URL}/admin-transfer?token=${encodeURIComponent(token)}`;
  const initiatorUser = await User.findById(initiator.userId);
  const fromName = initiatorUser
    ? `${initiatorUser.firstName} ${initiatorUser.lastName}`
    : "Your school admin";
  const sent = await trySendEmail(
    {
      to: target.email,
      ...adminTransferTemplate(target.firstName, fromName, school.name, link),
    },
    "admin transfer",
    { schoolId: school._id.toString(), toUserId: target._id.toString() }
  );
  if (!sent) {
    // The email is the only way the link reaches the new admin, so nothing has
    // started: drop the unsent token and say so (not an opaque 500). Trying
    // again issues a fresh link.
    await SingleUseToken.deleteOne({ _id: transfer._id });
    throw new AppError(
      "INTERNAL_ERROR",
      `We couldn't email ${target.email}, so the transfer wasn't started. Try again in a few minutes.`,
      503
    );
  }

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: initiator.userId,
      actorRoleAtTime: "school_admin",
      action: "admin_transfer.initiate",
      resource: "school",
      resourceId: school._id,
      after: {
        fromUserId: initiator.userId.toString(),
        toUserId: target._id.toString(),
      },
    },
    initiator.meta
  );
}

export async function accept(
  acceptor: { userId: Types.ObjectId; meta: RequestMeta },
  token: string
): Promise<{ schoolId: string }> {
  const hash = hashSingleUseToken(token);
  const record = await SingleUseToken.findOne({
    purpose: "admin_transfer",
    tokenHash: hash,
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid or expired transfer token.",
      400
    );
  }
  const payload = record.payload as {
    schoolId: string;
    fromUserId: string;
    toUserId: string;
  };
  if (payload.toUserId !== acceptor.userId.toString()) {
    throw new AppError(
      "FORBIDDEN",
      "This transfer was issued to a different user.",
      403
    );
  }

  const schoolId = new Types.ObjectId(payload.schoolId);
  const fromUserId = new Types.ObjectId(payload.fromUserId);
  await swapOwner(schoolId, fromUserId, acceptor.userId);

  await SingleUseToken.updateOne(
    { _id: record._id },
    { $set: { consumedAt: new Date() } }
  );

  await auditLogger.log(
    {
      schoolId,
      actorId: acceptor.userId,
      actorRoleAtTime: "school_admin",
      action: "admin_transfer.complete",
      resource: "school",
      resourceId: schoolId,
      before: { ownerUserId: fromUserId.toString() },
      after: { ownerUserId: acceptor.userId.toString() },
    },
    acceptor.meta
  );

  return { schoolId: schoolId.toString() };
}

// Moves the school_admin role and School.ownerUserId to `toUserId`. The old
// owner (when known) loses school_admin but keeps any other role they hold.
async function swapOwner(
  schoolId: Types.ObjectId,
  fromUserId: Types.ObjectId | null,
  toUserId: Types.ObjectId
): Promise<void> {
  const schoolAdminRole = await Role.findOne({ key: "school_admin", schoolId });
  if (!schoolAdminRole)
    throw new AppError("INTERNAL_ERROR", "school_admin role missing.", 500);

  await UserRole.updateOne(
    { userId: toUserId, roleId: schoolAdminRole._id, schoolId },
    {
      $setOnInsert: { userId: toUserId, roleId: schoolAdminRole._id, schoolId },
    },
    { upsert: true }
  );
  if (fromUserId && !fromUserId.equals(toUserId)) {
    await UserRole.deleteOne({
      userId: fromUserId,
      roleId: schoolAdminRole._id,
      schoolId,
    });
  }
  await School.updateOne(
    { _id: schoolId },
    { $set: { ownerUserId: toUserId, updatedBy: toUserId } }
  );
  await syncUserRoleKeys(toUserId);
  if (fromUserId) await syncUserRoleKeys(fromUserId);
}

// What the accept page shows before the user confirms. Only the addressee
// sees the details; anyone else learns only that the link isn't theirs.
export async function preview(
  viewer: { userId: Types.ObjectId },
  token: string
): Promise<{
  forYou: boolean;
  schoolName: string | null;
  fromName: string | null;
  expiresAt: string;
}> {
  const record = await SingleUseToken.findOne({
    purpose: "admin_transfer",
    tokenHash: hashSingleUseToken(token),
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "This transfer link is invalid or has expired.",
      400
    );
  }
  const payload = record.payload as {
    schoolId: string;
    fromUserId: string;
    toUserId: string;
  };
  const forYou = payload.toUserId === viewer.userId.toString();
  if (!forYou) {
    return {
      forYou,
      schoolName: null,
      fromName: null,
      expiresAt: record.expiresAt.toISOString(),
    };
  }
  const [school, from] = await Promise.all([
    School.findById(payload.schoolId).select("name"),
    User.findById(payload.fromUserId).select("firstName lastName"),
  ]);
  return {
    forYou,
    schoolName: school?.name ?? null,
    fromName: from ? `${from.firstName} ${from.lastName}` : null,
    expiresAt: record.expiresAt.toISOString(),
  };
}

// super admin moves ownership when the current admin can't
// (left the school, lost access). The target must already be a member.
export async function force(
  actor: { userId: Types.ObjectId; meta: RequestMeta },
  schoolId: Types.ObjectId,
  targetEmail: string,
  reason: string
): Promise<{ schoolId: string; ownerUserId: string }> {
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "School not found.", 404);
  if (school.status !== "active" && school.status !== "suspended") {
    throw new AppError(
      "CONFLICT",
      "Only approved schools have an admin to transfer.",
      409
    );
  }
  const target = await User.findOne({
    email: targetEmail.toLowerCase(),
    deletedAt: null,
  });
  if (!target)
    throw new AppError("NOT_FOUND", "No account uses that email.", 404);
  const membership = await UserRole.findOne({
    userId: target._id,
    schoolId: school._id,
  });
  if (!membership) {
    throw new AppError(
      "FORBIDDEN",
      "That person is not a member of this school. Add them to the school first.",
      403
    );
  }
  if (school.ownerUserId?.equals(target._id)) {
    throw new AppError(
      "CONFLICT",
      "That person already owns this school.",
      409
    );
  }
  const fromUserId = school.ownerUserId ?? null;
  await swapOwner(school._id, fromUserId, target._id);
  // Any pending owner-initiated transfer is now moot.
  await SingleUseToken.updateMany(
    {
      purpose: "admin_transfer",
      consumedAt: null,
      "payload.schoolId": school._id.toString(),
    },
    { $set: { consumedAt: new Date() } }
  );
  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.force_admin_transfer",
      resource: "school",
      resourceId: school._id,
      before: { ownerUserId: fromUserId?.toString() ?? null },
      after: { ownerUserId: target._id.toString(), reason },
    },
    actor.meta
  );
  return {
    schoolId: school._id.toString(),
    ownerUserId: target._id.toString(),
  };
}
