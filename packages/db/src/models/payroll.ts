import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

interface SalaryComponent {
  name: string;
  amount: number;
  // Earnings add to base; deductions subtract. spec-friendly: keep it simple.
  kind: "earning" | "deduction";
}

const SalaryComponentSchema = new Schema<SalaryComponent>(
  {
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    kind: { type: String, enum: ["earning", "deduction"], required: true },
  },
  { _id: false }
);

// --- Salary structure -----------------------------------------------------
export interface SalaryStructureDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  name: string; // "Teacher - Grade 1", "Admin - Senior", …
  baseAmount: number;
  components: SalaryComponent[];
  description: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const SalaryStructureSchema = new Schema<SalaryStructureDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    baseAmount: { type: Number, required: true, min: 0 },
    components: { type: [SalaryComponentSchema], default: [] },
    description: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

SalaryStructureSchema.index({ schoolId: 1, name: 1 }, { unique: true });
applySoftDelete(SalaryStructureSchema);

export const SalaryStructure: Model<SalaryStructureDoc> =
  model<SalaryStructureDoc>("SalaryStructure", SalaryStructureSchema);

// --- Salary record (a single payroll run for one person) ------------------
export type SalaryStatus = "pending" | "paid" | "cancelled";

interface SalarySnapshot {
  name: string;
  amount: number;
  kind: "earning" | "deduction";
}

const SalarySnapshotSchema = new Schema<SalarySnapshot>(
  {
    name: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    kind: { type: String, enum: ["earning", "deduction"], required: true },
  },
  { _id: false }
);

export interface SalaryRecordDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  // One of these is set per record.
  teacherId: Types.ObjectId | null;
  staffId: Types.ObjectId | null;
  structureId: Types.ObjectId | null;
  year: number;
  month: number; // 1-12
  baseAmount: number;
  earnings: number;
  deductions: number;
  netAmount: number;
  components: SalarySnapshot[];
  payslipNumber: string;
  status: SalaryStatus;
  paidAt: Date | null;
  paymentReference: string;
  paymentMethod:
    "cash" | "bank_transfer" | "online" | "cheque" | "other" | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const SalaryRecordSchema = new Schema<SalaryRecordDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
      index: true,
    },
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
      index: true,
    },
    structureId: {
      type: Schema.Types.ObjectId,
      ref: "SalaryStructure",
      default: null,
    },
    year: { type: Number, required: true, min: 2000, max: 3000 },
    month: { type: Number, required: true, min: 1, max: 12 },
    baseAmount: { type: Number, required: true, min: 0 },
    earnings: { type: Number, required: true, min: 0, default: 0 },
    deductions: { type: Number, required: true, min: 0, default: 0 },
    netAmount: { type: Number, required: true, min: 0 },
    components: { type: [SalarySnapshotSchema], default: [] },
    payslipNumber: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "paid", "cancelled"],
      default: "pending",
      index: true,
    },
    paidAt: { type: Date, default: null },
    paymentReference: { type: String, default: "" },
    paymentMethod: {
      type: String,
      enum: ["cash", "bank_transfer", "online", "cheque", "other", null],
      default: null,
    },
    notes: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

SalaryRecordSchema.index({ schoolId: 1, year: 1, month: 1, status: 1 });
SalaryRecordSchema.index({ schoolId: 1, payslipNumber: 1 }, { unique: true });
SalaryRecordSchema.index(
  { schoolId: 1, teacherId: 1, year: 1, month: 1 },
  {
    unique: true,
    partialFilterExpression: {
      teacherId: { $type: "objectId" },
      deletedAt: null,
    },
  }
);
SalaryRecordSchema.index(
  { schoolId: 1, staffId: 1, year: 1, month: 1 },
  {
    unique: true,
    partialFilterExpression: {
      staffId: { $type: "objectId" },
      deletedAt: null,
    },
  }
);
applySoftDelete(SalaryRecordSchema);

export const SalaryRecord: Model<SalaryRecordDoc> = model<SalaryRecordDoc>(
  "SalaryRecord",
  SalaryRecordSchema
);
