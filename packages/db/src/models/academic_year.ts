import { applySoftDelete, baseSchemaFields } from "../base.js";
import { model, type Model, Schema, type Types } from "mongoose";

export interface AcademicYearDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  name: string; // e.g. "2026-2027"
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const AcademicYearSchema = new Schema<AcademicYearDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isCurrent: { type: Boolean, default: false, index: true },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

AcademicYearSchema.index({ schoolId: 1, name: 1 }, { unique: true });
applySoftDelete(AcademicYearSchema);

export const AcademicYear: Model<AcademicYearDoc> = model<AcademicYearDoc>(
  "AcademicYear",
  AcademicYearSchema
);
