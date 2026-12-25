import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// One teaching period in a section's weekly timetable.
// dayOfWeek: 1 = Monday .. 7 = Sunday (ISO 8601). period: 1-based slot index.
export interface TimetableSlotDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  sectionId: Types.ObjectId;
  dayOfWeek: number;
  period: number;
  startTime: string; // "HH:MM", 24h
  endTime: string;
  subjectId: Types.ObjectId | null;
  teacherId: Types.ObjectId | null;
  room: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const TimetableSlotSchema = new Schema<TimetableSlotDoc>(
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
    sectionId: {
      type: Schema.Types.ObjectId,
      ref: "Section",
      required: true,
      index: true,
    },
    dayOfWeek: { type: Number, required: true, min: 1, max: 7 },
    period: { type: Number, required: true, min: 1, max: 16 },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    subjectId: {
      type: Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
      index: true,
    },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
      index: true,
    },
    room: { type: String, default: "", trim: true },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

// One slot per section per day/period; a teacher can't be in two places.
TimetableSlotSchema.index(
  { schoolId: 1, sectionId: 1, dayOfWeek: 1, period: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
TimetableSlotSchema.index({
  schoolId: 1,
  teacherId: 1,
  dayOfWeek: 1,
  period: 1,
});
applySoftDelete(TimetableSlotSchema);

export const TimetableSlot: Model<TimetableSlotDoc> = model<TimetableSlotDoc>(
  "TimetableSlot",
  TimetableSlotSchema
);
