import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

export interface ExamDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  name: string; // "Term 1", "Mid-year", …
  startDate: Date;
  endDate: Date;
  maxMarks: number;
  subjectIds: Types.ObjectId[];
  classIds: Types.ObjectId[];
  description: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const ExamSchema = new Schema<ExamDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: "AcademicYear",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    maxMarks: { type: Number, required: true, min: 1 },
    subjectIds: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
    classIds: [{ type: Schema.Types.ObjectId, ref: "Class" }],
    description: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

ExamSchema.index({ schoolId: 1, academicYearId: 1, name: 1 }, { unique: true });
applySoftDelete(ExamSchema);

export const Exam: Model<ExamDoc> = model<ExamDoc>("Exam", ExamSchema);
