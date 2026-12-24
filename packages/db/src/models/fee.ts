import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

export type FeeFrequency = "one_time" | "monthly" | "quarterly" | "yearly";

interface FeeItem {
  name: string;
  amount: number;
  description: string;
}

const FeeItemSchema = new Schema<FeeItem>(
  {
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    description: { type: String, default: "" },
  },
  { _id: false }
);

// --- Fee structure --------------------------------------------------------
export interface FeeStructureDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  name: string;
  // Optional scoping. Null means "applies to any class".
  classId: Types.ObjectId | null;
  frequency: FeeFrequency;
  // For monthly/quarterly/yearly: day of the period the invoice is due.
  dueDayOfPeriod: number;
  items: FeeItem[];
  totalAmount: number; // sum of items.amount, kept in sync via pre-save.
  description: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const FeeStructureSchema = new Schema<FeeStructureDoc>(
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
    classId: {
      type: Schema.Types.ObjectId,
      ref: "Class",
      default: null,
      index: true,
    },
    frequency: {
      type: String,
      enum: ["one_time", "monthly", "quarterly", "yearly"],
      required: true,
    },
    dueDayOfPeriod: { type: Number, min: 1, max: 31, default: 5 },
    items: { type: [FeeItemSchema], default: [] },
    totalAmount: { type: Number, default: 0 },
    description: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

FeeStructureSchema.pre("save", function () {
  const doc = this as unknown as FeeStructureDoc;
  doc.totalAmount = doc.items.reduce(
    (sum, item) => sum + (item.amount ?? 0),
    0
  );
});

FeeStructureSchema.index(
  { schoolId: 1, academicYearId: 1, name: 1 },
  { unique: true }
);
applySoftDelete(FeeStructureSchema);

export const FeeStructure: Model<FeeStructureDoc> = model<FeeStructureDoc>(
  "FeeStructure",
  FeeStructureSchema
);

// --- Fee invoice ----------------------------------------------------------
export type InvoiceStatus =
  "pending" | "partial" | "paid" | "waived" | "cancelled";

export interface InvoiceLine {
  name: string;
  amount: number;
}

const InvoiceLineSchema = new Schema<InvoiceLine>(
  {
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

export interface FeeInvoiceDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  studentId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  feeStructureId: Types.ObjectId | null;
  // For recurring frequencies: which period this invoice covers, e.g. "2026-06".
  periodKey: string;
  invoiceNumber: string;
  lines: InvoiceLine[];
  totalAmount: number;
  amountPaid: number;
  amountWaived: number;
  dueDate: Date;
  status: InvoiceStatus;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const FeeInvoiceSchema = new Schema<FeeInvoiceDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: "AcademicYear",
      required: true,
      index: true,
    },
    feeStructureId: {
      type: Schema.Types.ObjectId,
      ref: "FeeStructure",
      default: null,
      index: true,
    },
    periodKey: { type: String, required: true, index: true },
    invoiceNumber: { type: String, required: true },
    lines: { type: [InvoiceLineSchema], default: [] },
    totalAmount: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    amountWaived: { type: Number, default: 0, min: 0 },
    dueDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "partial", "paid", "waived", "cancelled"],
      default: "pending",
      index: true,
    },
    notes: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

// (schoolId, studentId, status) compound for collection dashboards.
FeeInvoiceSchema.index({ schoolId: 1, studentId: 1, status: 1 });
// One invoice per (student, structure, period) so /generate is idempotent.
FeeInvoiceSchema.index(
  { schoolId: 1, studentId: 1, feeStructureId: 1, periodKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      deletedAt: null,
      feeStructureId: { $type: "objectId" },
    },
  }
);
FeeInvoiceSchema.index({ schoolId: 1, invoiceNumber: 1 }, { unique: true });
applySoftDelete(FeeInvoiceSchema);

export const FeeInvoice: Model<FeeInvoiceDoc> = model<FeeInvoiceDoc>(
  "FeeInvoice",
  FeeInvoiceSchema
);

// --- Fee payment ----------------------------------------------------------
export type PaymentMethod =
  "cash" | "bank_transfer" | "online" | "cheque" | "other";

export interface FeePaymentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  invoiceId: Types.ObjectId;
  studentId: Types.ObjectId;
  amount: number;
  method: PaymentMethod;
  reference: string;
  receivedAt: Date;
  receiptNumber: string;
  receivedById: Types.ObjectId | null;
  isWaiver: boolean;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const FeePaymentSchema = new Schema<FeePaymentDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "FeeInvoice",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    method: {
      type: String,
      enum: ["cash", "bank_transfer", "online", "cheque", "other"],
      required: true,
    },
    reference: { type: String, default: "" },
    receivedAt: { type: Date, required: true, default: () => new Date() },
    receiptNumber: { type: String, required: true },
    receivedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    isWaiver: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

FeePaymentSchema.index({ schoolId: 1, receiptNumber: 1 }, { unique: true });
FeePaymentSchema.index({ schoolId: 1, receivedAt: -1 });
applySoftDelete(FeePaymentSchema);

export const FeePayment: Model<FeePaymentDoc> = model<FeePaymentDoc>(
  "FeePayment",
  FeePaymentSchema
);
