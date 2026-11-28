import { Schema, model, type Model, type Types } from "mongoose";

export interface RefreshTokenDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  // For rotation: when rotated, the row is updated with replacedByTokenHash
  // and revokedAt is set. New row inserted. Old row kept for audit (24h grace).
  replacedByTokenHash: string | null;
  revokedAt: Date | null;
  ip: string | null;
  userAgent: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RefreshTokenSchema = new Schema<RefreshTokenDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: { type: String, required: true, unique: true, index: true },
    replacedByTokenHash: { type: String, default: null },
    revokedAt: { type: Date, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    // Indexed by the TTL index below. A second plain `expiresAt_1` index on
    // the same key makes MongoDB refuse the TTL one, so tokens never expire.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

// Mongo TTL: drop tokens 30 days after expiry to keep the collection lean.
RefreshTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 30, name: "ttl_after_expiry" }
);

export const RefreshToken: Model<RefreshTokenDoc> = model<RefreshTokenDoc>(
  "RefreshToken",
  RefreshTokenSchema
);
