import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import type { SchoolStatus, InstitutionType } from "@fluxlearn/types/roles";

export interface SchoolDoc {
  _id: Types.ObjectId;
  name: string;
  type: InstitutionType;
  address: string;
  contactEmail: string;
  contactPhone: string;
  expectedStudentCount: number;
  status: SchoolStatus;
  approvedAt: Date | null;
  approvedBy: Types.ObjectId | null;
  rejectedAt: Date | null;
  rejectedReason: string | null;
  suspendedAt: Date | null;
  suspendedReason: string | null;
  ownerUserId: Types.ObjectId | null;
  locale: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const SchoolSchema = new Schema<SchoolDoc>(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["school", "college", "institute", "coaching"],
      required: true,
    },
    address: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    contactPhone: { type: String, required: true, trim: true },
    expectedStudentCount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending_approval", "active", "suspended", "rejected"],
      default: "pending_approval",
      index: true,
    },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    rejectedAt: { type: Date, default: null },
    rejectedReason: { type: String, default: null },
    suspendedAt: { type: Date, default: null },
    suspendedReason: { type: String, default: null },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    locale: { type: String, default: "en-US" },
    currency: { type: String, default: "USD" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

applySoftDelete(SchoolSchema);

export const School: Model<SchoolDoc> = model<SchoolDoc>(
  "School",
  SchoolSchema
);
