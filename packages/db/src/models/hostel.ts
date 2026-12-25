import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// Boarding rooms and who sleeps in each.
export interface HostelRoomDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  building: string;
  roomNumber: string;
  floor: string;
  gender: "boys" | "girls" | "mixed";
  capacity: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const HostelRoomSchema = new Schema<HostelRoomDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    building: { type: String, required: true, trim: true },
    roomNumber: { type: String, required: true, trim: true },
    floor: { type: String, default: "", trim: true },
    gender: {
      type: String,
      enum: ["boys", "girls", "mixed"],
      default: "mixed",
    },
    capacity: { type: Number, required: true, min: 1, default: 4 },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);
HostelRoomSchema.index(
  { schoolId: 1, building: 1, roomNumber: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
applySoftDelete(HostelRoomSchema);

export const HostelRoom: Model<HostelRoomDoc> = model<HostelRoomDoc>(
  "HostelRoom",
  HostelRoomSchema
);

export interface HostelAllocationDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  roomId: Types.ObjectId;
  studentId: Types.ObjectId;
  allocatedAt: Date;
  vacatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const HostelAllocationSchema = new Schema<HostelAllocationDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: "HostelRoom",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    allocatedAt: { type: Date, required: true },
    vacatedAt: { type: Date, default: null, index: true },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);
// A student sleeps in at most one room at a time. Past allocations stay as
// history once vacated.
HostelAllocationSchema.index(
  { schoolId: 1, studentId: 1 },
  {
    unique: true,
    partialFilterExpression: { vacatedAt: null, deletedAt: null },
  }
);
applySoftDelete(HostelAllocationSchema);

export const HostelAllocation: Model<HostelAllocationDoc> =
  model<HostelAllocationDoc>("HostelAllocation", HostelAllocationSchema);
