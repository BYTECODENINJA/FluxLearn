import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";
import type { EncryptedField } from "../crypto.js";

// An application to join the school, before a Student exists.
// Applicant PII (date of birth, guardian phone, address) is envelope
// encrypted like the Student / Parent fields it becomes.
export const ADMISSION_STATUSES = [
  "submitted",
  "reviewing",
  "interview",
  "offered",
  "enrolled",
  "rejected",
  "withdrawn",
] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];

export interface AdmissionApplicationDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  applicationNumber: string;
  academicYearId: Types.ObjectId;
  desiredClassId: Types.ObjectId;
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "unspecified";
  dateOfBirth: EncryptedField | null;
  address: EncryptedField | null;
  previousSchool: string;
  guardianFirstName: string;
  guardianLastName: string;
  guardianRelation: "father" | "mother" | "guardian" | "other";
  guardianEmail: string;
  guardianPhone: EncryptedField | null;
  notes: string;
  status: AdmissionStatus;
  interviewAt: Date | null;
  decisionNote: string;
  studentId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const AdmissionApplicationSchema = new Schema<AdmissionApplicationDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    applicationNumber: { type: String, required: true, trim: true },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: "AcademicYear",
      required: true,
      index: true,
    },
    desiredClassId: {
      type: Schema.Types.ObjectId,
      ref: "Class",
      required: true,
      index: true,
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    gender: {
      type: String,
      enum: ["male", "female", "other", "unspecified"],
      default: "unspecified",
    },
    dateOfBirth: encryptedPathOptions(),
    address: encryptedPathOptions(),
    previousSchool: { type: String, default: "", trim: true },
    guardianFirstName: { type: String, required: true, trim: true },
    guardianLastName: { type: String, required: true, trim: true },
    guardianRelation: {
      type: String,
      enum: ["father", "mother", "guardian", "other"],
      default: "guardian",
    },
    guardianEmail: { type: String, default: "", trim: true, lowercase: true },
    guardianPhone: encryptedPathOptions(),
    notes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ADMISSION_STATUSES,
      default: "submitted",
      index: true,
    },
    interviewAt: { type: Date, default: null },
    decisionNote: { type: String, default: "", trim: true },
    studentId: { type: Schema.Types.ObjectId, ref: "Student", default: null },
    ...baseSchemaFields(),
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        const r = ret as Record<string, unknown>;
        delete r.dateOfBirth;
        delete r.address;
        delete r.guardianPhone;
        return ret;
      },
    },
  }
);

AdmissionApplicationSchema.index(
  { schoolId: 1, applicationNumber: 1 },
  { unique: true }
);
applySoftDelete(AdmissionApplicationSchema);
applyEncryptedUpdates(AdmissionApplicationSchema);

export const AdmissionApplication: Model<AdmissionApplicationDoc> =
  model<AdmissionApplicationDoc>(
    "AdmissionApplication",
    AdmissionApplicationSchema
  );
