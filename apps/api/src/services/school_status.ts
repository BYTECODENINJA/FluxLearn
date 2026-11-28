// A school's lifecycle status decides whether its members may use it at all.
// Only an `active` school is open: suspending one freezes every
// sign-in and every existing session for its members. Super admins and
// visitor accounts (no school membership) never pass through here.
//
// requireAuth checks this on every tenant request, so statuses are cached in
// process for a few seconds. Suspend / reactivate / approve / reject call
// forgetSchoolStatus(), so on a single API instance the change is immediate;
// other instances catch up within STATUS_TTL_MS.

import type { Types } from "mongoose";
import { School } from "@fluxlearn/db";
import type { SchoolStatus } from "@fluxlearn/types/roles";
import { AppError } from "../utils/envelope.js";

const STATUS_TTL_MS = 10_000;

// `null` = the school no longer exists (or was soft-deleted).
const cache = new Map<
  string,
  { status: SchoolStatus | null; expiresAt: number }
>();

export async function schoolStatus(
  schoolId: Types.ObjectId
): Promise<SchoolStatus | null> {
  const key = schoolId.toString();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.status;
  const school = await School.findById(schoolId).select("status");
  const status = school ? school.status : null;
  cache.set(key, { status, expiresAt: Date.now() + STATUS_TTL_MS });
  return status;
}

export function forgetSchoolStatus(schoolId: Types.ObjectId): void {
  cache.delete(schoolId.toString());
}

export function _clearSchoolStatusCacheForTests(): void {
  cache.clear();
}

const CLOSED_MESSAGE: Record<Exclude<SchoolStatus, "active">, string> = {
  suspended:
    "This school is suspended, so sign-in is paused for everyone there. Contact the platform team to restore access.",
  pending_approval:
    "This school is still waiting for approval. You can sign in once it is approved.",
  rejected:
    "This school's application was rejected, so it can't be signed in to.",
};

/** INACTIVE_ACCOUNT error explaining why a school is closed; null when it is open. */
export function closedSchoolError(
  status: SchoolStatus | null,
  httpStatus: 401 | 403
): AppError | null {
  if (status === "active") return null;
  const message = status
    ? CLOSED_MESSAGE[status]
    : "This school is no longer available.";
  return new AppError("INACTIVE_ACCOUNT", message, httpStatus);
}

/** Throws INACTIVE_ACCOUNT unless the school is active. */
export async function assertSchoolOpen(
  schoolId: Types.ObjectId,
  httpStatus: 401 | 403
): Promise<void> {
  const error = closedSchoolError(await schoolStatus(schoolId), httpStatus);
  if (error) throw error;
}
