import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

export interface EnrollmentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  studentId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  sectionId: Types.ObjectId;
  rollNumber: string | null;
  status: "active" | "transferred" | "graduated" | "withdrawn";
  enrolledAt: Date;
  endedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const EnrollmentSchema = new Schema<EnrollmentDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: "AcademicYear",
      required: true,
      index: true,
    },
    sectionId: {
      type: Schema.Types.ObjectId,
      ref: "Section",
      required: true,
      index: true,
    },
    rollNumber: { type: String, default: null, trim: true },
    status: {
      type: String,
      enum: ["active", "transferred", "graduated", "withdrawn"],
      default: "active",
      index: true,
    },
    enrolledAt: { type: Date, default: () => new Date() },
    endedAt: { type: Date, default: null },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

// One active enrollment per (student, academic year).
EnrollmentSchema.index(
  { schoolId: 1, studentId: 1, academicYearId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
EnrollmentSchema.index({ schoolId: 1, sectionId: 1, status: 1 });
applySoftDelete(EnrollmentSchema);

export const Enrollment: Model<EnrollmentDoc> = model<EnrollmentDoc>(
  "Enrollment",
  EnrollmentSchema
);
