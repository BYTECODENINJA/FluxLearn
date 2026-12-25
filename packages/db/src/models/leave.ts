import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// Leave for a student, teacher or staff member. Approved leave is
// written to attendance as "excused" for the school days it covers.
export type LeaveSubject = "student" | "teacher" | "staff";
export type LeaveType = "sick" | "casual" | "family" | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LeaveRequestDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  requesterUserId: Types.ObjectId;
  subject: LeaveSubject;
  studentId: Types.ObjectId | null;
  teacherId: Types.ObjectId | null;
  staffId: Types.ObjectId | null;
  type: LeaveType;
  fromDate: Date;
  toDate: Date;
  reason: string;
  status: LeaveStatus;
  decidedById: Types.ObjectId | null;
  decidedAt: Date | null;
  decisionNote: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const LeaveRequestSchema = new Schema<LeaveRequestDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    requesterUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    subject: {
      type: String,
      enum: ["student", "teacher", "staff"],
      required: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      default: null,
      index: true,
    },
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
    type: {
      type: String,
      enum: ["sick", "casual", "family", "other"],
      required: true,
    },
    fromDate: { type: Date, required: true, index: true },
    toDate: { type: Date, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
      index: true,
    },
    decidedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
    decisionNote: { type: String, default: "", trim: true },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

LeaveRequestSchema.index({ schoolId: 1, status: 1, fromDate: -1 });
applySoftDelete(LeaveRequestSchema);

export const LeaveRequest: Model<LeaveRequestDoc> = model<LeaveRequestDoc>(
  "LeaveRequest",
  LeaveRequestSchema
);
