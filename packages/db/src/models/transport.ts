import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// School bus routes and the students who ride them.
export interface TransportStop {
  name: string;
  time: string; // "HH:MM" morning pickup
}

export interface TransportRouteDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  name: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  stops: TransportStop[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const StopSchema = new Schema<TransportStop>(
  {
    name: { type: String, required: true, trim: true },
    time: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const TransportRouteSchema = new Schema<TransportRouteDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    vehicleNumber: { type: String, default: "", trim: true },
    driverName: { type: String, default: "", trim: true },
    driverPhone: { type: String, default: "", trim: true },
    capacity: { type: Number, default: 40, min: 0 },
    stops: { type: [StopSchema], default: [] },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);
TransportRouteSchema.index({ schoolId: 1, name: 1 });
applySoftDelete(TransportRouteSchema);

export const TransportRoute: Model<TransportRouteDoc> =
  model<TransportRouteDoc>("TransportRoute", TransportRouteSchema);

export interface TransportAssignmentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  routeId: Types.ObjectId;
  studentId: Types.ObjectId;
  stopName: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const TransportAssignmentSchema = new Schema<TransportAssignmentDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    routeId: {
      type: Schema.Types.ObjectId,
      ref: "TransportRoute",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    stopName: { type: String, default: "", trim: true },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);
// A student rides one route at a time.
TransportAssignmentSchema.index(
  { schoolId: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
applySoftDelete(TransportAssignmentSchema);

export const TransportAssignment: Model<TransportAssignmentDoc> =
  model<TransportAssignmentDoc>(
    "TransportAssignment",
    TransportAssignmentSchema
  );
