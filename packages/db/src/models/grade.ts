import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// defaults to percentage + letter grade. Tenant-overridable
// later via a grading-scheme model in Phase 5+.
export interface GradeDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  examId: Types.ObjectId;
  studentId: Types.ObjectId;
  subjectId: Types.ObjectId;
  sectionId: Types.ObjectId;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  letter: string; // computed on save from percentage
  remark: string;
  enteredById: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

export function gradeLetterFor(percentage: number): string {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B";
  if (percentage >= 60) return "C";
  if (percentage >= 50) return "D";
  if (percentage >= 40) return "E";
  return "F";
}

const GradeSchema = new Schema<GradeDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    examId: {
      type: Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    subjectId: {
      type: Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
      index: true,
    },
    sectionId: {
      type: Schema.Types.ObjectId,
      ref: "Section",
      required: true,
      index: true,
    },
    marksObtained: { type: Number, required: true, min: 0 },
    maxMarks: { type: Number, required: true, min: 1 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    letter: { type: String, required: true },
    remark: { type: String, default: "" },
    enteredById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

GradeSchema.index(
  { schoolId: 1, examId: 1, studentId: 1, subjectId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
GradeSchema.index({ schoolId: 1, examId: 1, sectionId: 1, subjectId: 1 });
applySoftDelete(GradeSchema);

export const Grade: Model<GradeDoc> = model<GradeDoc>("Grade", GradeSchema);

// Auto-compute percentage + letter on every save.
GradeSchema.pre("save", function () {
  const doc = this as unknown as GradeDoc;
  const pct = Math.max(
    0,
    Math.min(100, (doc.marksObtained / doc.maxMarks) * 100)
  );
  doc.percentage = Math.round(pct * 100) / 100;
  doc.letter = gradeLetterFor(doc.percentage);
});
