// "Set your password" invite for a sign-in an admin created on someone's
// behalf: a teacher, staff member or parent added to a school, a school owner
// created directly by the platform, or a platform admin.
//
// The account already exists when this runs, so the invite is best-effort: if
// the token can't be stored or the email can't be delivered, the failure is
// logged and the caller carries on (the person can still use "Forgot
// password"). Returns whether the email went out.

import type { Types } from "mongoose";
import { School, SingleUseToken } from "@fluxlearn/db";
import { loadServerEnv } from "@fluxlearn/config/server";
import { generateSingleUseToken } from "../../utils/jwt.js";
import { accountInviteTtlMinutes, expiresIn } from "../../utils/token_ttl.js";
import { logger } from "../../utils/logger.js";
import { trySendEmail } from "../email/deliver.js";
import { accountInviteTemplate } from "../email/templates.js";

export interface InviteTarget {
  _id: Types.ObjectId;
  email: string;
  firstName: string;
}

export async function sendAccountInvite(input: {
  user: InviteTarget;
  /** "a teacher", "a staff member", "a parent", … */
  roleLabel: string;
  /** The school that added them; null for a platform account. */
  schoolId: Types.ObjectId | null;
}): Promise<boolean> {
  const { user } = input;
  try {
    const env = loadServerEnv();
    const { token, hash } = generateSingleUseToken();
    await SingleUseToken.create({
      userId: user._id,
      purpose: "password_reset",
      tokenHash: hash,
      expiresAt: expiresIn(accountInviteTtlMinutes()),
    });
    const school = input.schoolId
      ? await School.findById(input.schoolId).select("name")
      : null;
    const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    return await trySendEmail(
      {
        to: user.email,
        ...accountInviteTemplate({
          name: user.firstName,
          email: user.email,
          roleLabel: input.roleLabel,
          schoolName: school?.name ?? null,
          link,
        }),
      },
      "account invite",
      { userId: user._id.toString() }
    );
  } catch (err) {
    logger.warn(
      {
        userId: user._id.toString(),
        err: err instanceof Error ? err.message : String(err),
      },
      "account invite: could not issue the set-password link"
    );
    return false;
  }
}
