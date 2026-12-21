import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

export interface SubjectDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  name: string;
  code: string; // e.g. "MATH101"
  description: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const SubjectSchema = new Schema<SubjectDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    description: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

SubjectSchema.index({ schoolId: 1, code: 1 }, { unique: true });
applySoftDelete(SubjectSchema);

export const Subject: Model<SubjectDoc> = model<SubjectDoc>(
  "Subject",
  SubjectSchema
);
