import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// Stored as a UTC date at 00:00 to make "one attendance row per day" cheap.
export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface AttendanceRecordDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  date: Date;
  sectionId: Types.ObjectId;
  classId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  studentId: Types.ObjectId;
  status: AttendanceStatus;
  note: string;
  markedById: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const AttendanceRecordSchema = new Schema<AttendanceRecordDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    date: { type: Date, required: true, index: true },
    sectionId: {
      type: Schema.Types.ObjectId,
      ref: "Section",
      required: true,
      index: true,
    },
    classId: {
      type: Schema.Types.ObjectId,
      ref: "Class",
      required: true,
      index: true,
    },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: "AcademicYear",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      required: true,
    },
    note: { type: String, default: "" },
    markedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

// (schoolId, date, sectionId) compound; plus uniqueness per
// (date, section, student) so re-marking is an upsert.
AttendanceRecordSchema.index({ schoolId: 1, date: 1, sectionId: 1 });
AttendanceRecordSchema.index(
  { schoolId: 1, date: 1, sectionId: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
applySoftDelete(AttendanceRecordSchema);

export const AttendanceRecord: Model<AttendanceRecordDoc> =
  model<AttendanceRecordDoc>("AttendanceRecord", AttendanceRecordSchema);

// --- Staff attendance -----------------------------------------------------
export interface StaffAttendanceDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  date: Date;
  // Either a teacher OR a non-teaching staff member; whichever is non-null wins.
  teacherId: Types.ObjectId | null;
  staffId: Types.ObjectId | null;
  status: AttendanceStatus;
  note: string;
  markedById: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const StaffAttendanceSchema = new Schema<StaffAttendanceDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    date: { type: Date, required: true, index: true },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
      index: true,
    },
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      required: true,
    },
    note: { type: String, default: "" },
    markedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

// `$ne: null` is not allowed in a partial index (MongoDB rejects it, so the
// index was never built); `$type: "objectId"` selects the same rows.
StaffAttendanceSchema.index(
  { schoolId: 1, date: 1, teacherId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      teacherId: { $type: "objectId" },
      deletedAt: null,
    },
  }
);
StaffAttendanceSchema.index(
  { schoolId: 1, date: 1, staffId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      staffId: { $type: "objectId" },
      deletedAt: null,
    },
  }
);
applySoftDelete(StaffAttendanceSchema);

export const StaffAttendance: Model<StaffAttendanceDoc> =
  model<StaffAttendanceDoc>("StaffAttendance", StaffAttendanceSchema);
