import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";
import type { EncryptedField } from "../crypto.js";

export interface TeacherDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  userId: Types.ObjectId; // backing User account
  employeeId: string;
  firstName: string;
  lastName: string;
  phone: EncryptedField | null;
  dateOfBirth: EncryptedField | null;
  address: EncryptedField | null;
  qualification: string;
  subjectIds: Types.ObjectId[];
  joinedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const TeacherSchema = new Schema<TeacherDoc>(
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
      required: true,
      index: true,
    },
    employeeId: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    phone: encryptedPathOptions(),
    dateOfBirth: encryptedPathOptions(),
    address: encryptedPathOptions(),
    qualification: { type: String, default: "" },
    subjectIds: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
    joinedAt: { type: Date, default: null },
    ...baseSchemaFields(),
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        const r = ret as Record<string, unknown>;
        // PII is decrypted at the service boundary; strip raw blobs from JSON.
        delete r.phone;
        delete r.dateOfBirth;
        delete r.address;
        return ret;
      },
    },
  }
);

TeacherSchema.index({ schoolId: 1, employeeId: 1 }, { unique: true });
TeacherSchema.index({ schoolId: 1, userId: 1 }, { unique: true });
applySoftDelete(TeacherSchema);
applyEncryptedUpdates(TeacherSchema);

export const Teacher: Model<TeacherDoc> = model<TeacherDoc>(
  "Teacher",
  TeacherSchema
);
