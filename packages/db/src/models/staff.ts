import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";
import type { EncryptedField } from "../crypto.js";

export interface StaffDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  userId: Types.ObjectId | null;
  employeeId: string;
  firstName: string;
  lastName: string;
  designation: string;
  department: string;
  phone: EncryptedField | null;
  dateOfBirth: EncryptedField | null;
  address: EncryptedField | null;
  joinedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const StaffSchema = new Schema<StaffDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    employeeId: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    designation: { type: String, default: "" },
    department: { type: String, default: "" },
    phone: encryptedPathOptions(),
    dateOfBirth: encryptedPathOptions(),
    address: encryptedPathOptions(),
    joinedAt: { type: Date, default: null },
    ...baseSchemaFields(),
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        const r = ret as Record<string, unknown>;
        delete r.phone;
        delete r.dateOfBirth;
        delete r.address;
        return ret;
      },
    },
  }
);

StaffSchema.index({ schoolId: 1, employeeId: 1 }, { unique: true });
applySoftDelete(StaffSchema);
applyEncryptedUpdates(StaffSchema);

export const Staff: Model<StaffDoc> = model<StaffDoc>("Staff", StaffSchema);
