import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";
import type { EncryptedField } from "../crypto.js";

export type AuthProvider = "password" | "google" | "facebook";

export interface UserDoc {
  _id: Types.ObjectId;
  email: string;
  emailVerifiedAt: Date | null;
  // Optional: users created via federated identity (Google) have no password
  // until they explicitly set one via the password-reset flow..
  passwordHash: string | null;
  // Sign-in methods this user can use. Always contains "password" for users
  // created via /auth/register, "google" for users created via /auth/google.
  // Both can coexist when an account is linked.
  authProviders: AuthProvider[];
  googleId: string | null;
  facebookId: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  phone: EncryptedField | null;
  dateOfBirth: EncryptedField | null;
  address: EncryptedField | null;
  isActive: boolean;
  isPlatformUser: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  // Denormalized snapshot of every UserRole membership for this user.
  // Source of truth is the `userroles` collection - this field is rewritten
  // by syncUserRoleKeys() on every grant/revoke/approve so the user document
  // alone can answer "what roles does this user have" without a join.
  // NEVER read for security decisions; use resolveUserPermissions() instead.
  roleKeys: Array<{ key: string; schoolId: Types.ObjectId | null }>;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const UserSchema = new Schema<UserDoc>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    emailVerifiedAt: { type: Date, default: null },
    passwordHash: { type: String, default: null, select: false },
    authProviders: {
      type: [String],
      enum: ["password", "google", "facebook"],
      default: ["password"],
    },
    googleId: {
      type: String,
      default: null,
      // Partial index: enforce uniqueness only on documents where googleId is
      // a string. Sparse-unique alone collides on the second `null` document
      // in Mongo 7+, so we filter explicitly.
      index: {
        unique: true,
        partialFilterExpression: { googleId: { $type: "string" } },
      },
    },
    facebookId: {
      type: String,
      default: null,
      index: {
        unique: true,
        partialFilterExpression: { facebookId: { $type: "string" } },
      },
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    avatarUrl: { type: String, default: null },
    phone: encryptedPathOptions(),
    dateOfBirth: encryptedPathOptions(),
    address: encryptedPathOptions(),
    isActive: { type: Boolean, default: false, index: true },
    isPlatformUser: { type: Boolean, default: false, index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    roleKeys: {
      type: [
        new Schema(
          {
            key: { type: String, required: true },
            schoolId: {
              type: Schema.Types.ObjectId,
              ref: "School",
              default: null,
            },
          },
          { _id: false }
        ),
      ],
      default: [],
      index: true,
    },
    ...baseSchemaFields(),
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        // Strip server-only & encrypted blobs from JSON output by default.
        const r = ret as Record<string, unknown>;
        delete r.passwordHash;
        delete r.failedLoginAttempts;
        delete r.lockedUntil;
        delete r.phone;
        delete r.dateOfBirth;
        delete r.address;
        return ret;
      },
    },
  }
);

applySoftDelete(UserSchema);
applyEncryptedUpdates(UserSchema);

export const User: Model<UserDoc> = model<UserDoc>("User", UserSchema);
