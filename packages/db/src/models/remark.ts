import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

export type RemarkType = "behavior" | "academic" | "attendance" | "general";

export interface RemarkDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  studentId: Types.ObjectId;
  // Optional anchor: an exam or section the remark relates to.
  examId: Types.ObjectId | null;
  sectionId: Types.ObjectId | null;
  type: RemarkType;
  visibility: "private" | "parent" | "public";
  body: string;
  authorId: Types.ObjectId;
  authorRoleAtTime: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const RemarkSchema = new Schema<RemarkDoc>(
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
    examId: {
      type: Schema.Types.ObjectId,
      ref: "Exam",
      default: null,
      index: true,
    },
    sectionId: {
      type: Schema.Types.ObjectId,
      ref: "Section",
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: ["behavior", "academic", "attendance", "general"],
      required: true,
    },
    visibility: {
      type: String,
      enum: ["private", "parent", "public"],
      default: "parent",
    },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    authorRoleAtTime: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

RemarkSchema.index({ schoolId: 1, studentId: 1, createdAt: -1 });
applySoftDelete(RemarkSchema);

export const Remark: Model<RemarkDoc> = model<RemarkDoc>(
  "Remark",
  RemarkSchema
);
