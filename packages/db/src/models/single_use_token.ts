import { Schema, model, type Model, type Types } from "mongoose";

// Generic single-use, time-bound token. Used for:
//   - password reset
//   - email verification
//   - admin transfer accept
//
// Tokens are stored hashed (SHA-256); the plaintext is only ever sent to the
// owner's email..

export type SingleUseTokenPurpose =
  "password_reset" | "email_verification" | "admin_transfer";

export interface SingleUseTokenDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  purpose: SingleUseTokenPurpose;
  tokenHash: string;
  // Optional payload (e.g. for admin_transfer: { schoolId, fromUserId, toUserId })
  payload: Record<string, unknown>;
  consumedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SingleUseTokenSchema = new Schema<SingleUseTokenDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["password_reset", "email_verification", "admin_transfer"],
      required: true,
      index: true,
    },
    tokenHash: { type: String, required: true, unique: true, index: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    consumedAt: { type: Date, default: null },
    // Indexed by the TTL index below. A second plain `expiresAt_1` index on
    // the same key makes MongoDB refuse the TTL one, so tokens never expire.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

SingleUseTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24, name: "ttl_after_expiry" }
);

export const SingleUseToken: Model<SingleUseTokenDoc> =
  model<SingleUseTokenDoc>("SingleUseToken", SingleUseTokenSchema);
