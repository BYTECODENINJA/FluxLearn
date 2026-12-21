import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

export interface ClassDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  name: string; // e.g. "Grade 9"
  description: string;
  // Optional class teacher (homeroom). Per-section teachers live on Section.
  classTeacherId: Types.ObjectId | null;
  subjectIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const ClassSchema = new Schema<ClassDoc>(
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
    description: { type: String, default: "" },
    classTeacherId: {
      type: Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
      index: true,
    },
    subjectIds: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

ClassSchema.index(
  { schoolId: 1, academicYearId: 1, name: 1 },
  { unique: true }
);
applySoftDelete(ClassSchema);

export const Class: Model<ClassDoc> = model<ClassDoc>("Class", ClassSchema);
