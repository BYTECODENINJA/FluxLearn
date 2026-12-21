import { applySoftDelete, baseSchemaFields } from "../base.js";
import { model, type Model, Schema, type Types } from "mongoose";

export interface SectionDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  classId: Types.ObjectId;
  name: string; // e.g. "A", "B"
  // Seats for active enrollments. 0 = no limit.
  capacity: number;
  // Optional section homeroom teacher.
  teacherId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const SectionSchema = new Schema<SectionDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    classId: {
      type: Schema.Types.ObjectId,
      ref: "Class",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    capacity: { type: Number, default: 40, min: 0 },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
      index: true,
    },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

SectionSchema.index({ schoolId: 1, classId: 1, name: 1 }, { unique: true });
applySoftDelete(SectionSchema);

export const Section: Model<SectionDoc> = model<SectionDoc>(
  "Section",
  SectionSchema
);
