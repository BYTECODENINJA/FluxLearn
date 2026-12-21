import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";
import type { EncryptedField } from "../crypto.js";

export interface StudentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  // Students may or may not have a User account depending on age/policy.
  userId: Types.ObjectId | null;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "unspecified";
  phone: EncryptedField | null;
  dateOfBirth: EncryptedField | null;
  address: EncryptedField | null;
  parentIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const StudentSchema = new Schema<StudentDoc>(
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
    admissionNumber: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    gender: {
      type: String,
      enum: ["male", "female", "other", "unspecified"],
      default: "unspecified",
    },
    phone: encryptedPathOptions(),
    dateOfBirth: encryptedPathOptions(),
    address: encryptedPathOptions(),
    parentIds: [{ type: Schema.Types.ObjectId, ref: "Parent" }],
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

StudentSchema.index({ schoolId: 1, admissionNumber: 1 }, { unique: true });
applySoftDelete(StudentSchema);
applyEncryptedUpdates(StudentSchema);

export const Student: Model<StudentDoc> = model<StudentDoc>(
  "Student",
  StudentSchema
);
