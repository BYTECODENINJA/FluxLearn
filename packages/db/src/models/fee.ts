import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import type { EncryptedField } from "../crypto.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";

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
  // Short, human-typeable reference (<= 12 chars) printed on the invoice and
  // used as the PayBill account number / bank transfer reference / STK
  // AccountReference so incoming money can be matched automatically.
  paymentRef: string;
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
    paymentRef: { type: String, required: true, maxlength: 12, index: true },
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
// Payment references must be unique within a school so a PayBill / bank
// reference always identifies exactly one invoice.
FeeInvoiceSchema.index(
  { schoolId: 1, paymentRef: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
applySoftDelete(FeeInvoiceSchema);

export const FeeInvoice: Model<FeeInvoiceDoc> = model<FeeInvoiceDoc>(
  "FeeInvoice",
  FeeInvoiceSchema
);

// --- School-owned payment channels ----------------------------------------
// Each school configures its own M-Pesa PayBill/Till, bank account and (when
// approved) Daraja / bank API credentials. Fluxlearn never holds school funds.
export type PaymentChannelKind =
  "mpesa_paybill" | "mpesa_till" | "bank_account";

export interface ChannelCredentials {
  consumerKey?: string;
  consumerSecret?: string;
  passkey?: string;
  apiKey?: string;
  webhookSecret?: string;
}

export interface FeePaymentChannelDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  kind: PaymentChannelKind;
  label: string;
  isActive: boolean;
  currency: string;
  paybillNumber: string | null;
  tillNumber: string | null;
  bankName: string | null;
  accountNumber: string | null;
  branch: string | null;
  swiftCode: string | null;
  instructions: string;
  stkPushEnabled: boolean;
  mpesaShortcode: string | null;
  // Envelope-encrypted JSON of ChannelCredentials; never returned by the API.
  credentials: EncryptedField | null;
  // Encrypted plaintext of the random callback token so it can be included in
  // Daraja callback URLs; returned to admins only on creation / rotation.
  callbackToken: EncryptedField | null;
  // SHA-256 of the random token in the callback URL. Daraja callbacks carry
  // no signature, so the secret path token is the authentication mechanism.
  callbackTokenHash: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const FeePaymentChannelSchema = new Schema<FeePaymentChannelDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ["mpesa_paybill", "mpesa_till", "bank_account"],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    currency: { type: String, default: "KES", uppercase: true },
    paybillNumber: { type: String, default: null },
    tillNumber: { type: String, default: null },
    bankName: { type: String, default: null },
    accountNumber: { type: String, default: null },
    branch: { type: String, default: null },
    swiftCode: { type: String, default: null },
    instructions: { type: String, default: "" },
    stkPushEnabled: { type: Boolean, default: false },
    mpesaShortcode: { type: String, default: null },
    credentials: encryptedPathOptions(),
    callbackToken: encryptedPathOptions(),
    callbackTokenHash: { type: String, default: null },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

FeePaymentChannelSchema.index(
  { schoolId: 1, kind: 1, label: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
applyEncryptedUpdates(FeePaymentChannelSchema);
applySoftDelete(FeePaymentChannelSchema);

export const FeePaymentChannel: Model<FeePaymentChannelDoc> =
  model<FeePaymentChannelDoc>("FeePaymentChannel", FeePaymentChannelSchema);

// --- Fee payment ----------------------------------------------------------
export type PaymentMethod =
  | "mpesa_paybill"
  | "mpesa_stk"
  | "cash"
  | "bank_transfer"
  | "online"
  | "cheque"
  | "other";

export type PaymentStatus = "confirmed" | "pending_clearing" | "reversed";
export type PaymentSource =
  | "manual"
  | "mpesa_c2b"
  | "mpesa_stk"
  | "bank_ipn"
  | "statement_import"
  | "unmatched_allocation";

export interface FeePaymentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  invoiceId: Types.ObjectId;
  studentId: Types.ObjectId;
  amount: number;
  method: PaymentMethod;
  reference: string;
  // Provider transaction ID (M-Pesa TransID / MpesaReceiptNumber, bank IPN ID,
  // cheque number). Used with `source` for idempotent ingestion.
  externalReference: string | null;
  source: PaymentSource;
  status: PaymentStatus;
  channelId: Types.ObjectId | null;
  payerPhone: EncryptedField | null;
  clearedAt: Date | null;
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
      enum: [
        "mpesa_paybill",
        "mpesa_stk",
        "cash",
        "bank_transfer",
        "online",
        "cheque",
        "other",
      ],
      required: true,
    },
    reference: { type: String, default: "" },
    externalReference: { type: String, default: null },
    source: { type: String, default: "manual" },
    status: { type: String, default: "confirmed" },
    channelId: {
      type: Schema.Types.ObjectId,
      ref: "FeePaymentChannel",
      default: null,
    },
    payerPhone: encryptedPathOptions(),
    clearedAt: { type: Date, default: null },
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
FeePaymentSchema.index({ schoolId: 1, invoiceId: 1, status: 1 });
// Idempotency for webhooks / statement imports: the same provider transaction
// may be delivered more than once and must never credit an invoice twice.
FeePaymentSchema.index(
  { schoolId: 1, source: 1, externalReference: 1 },
  {
    unique: true,
    partialFilterExpression: {
      externalReference: { $type: "string" },
      source: { $type: "string" },
    },
  }
);
applyEncryptedUpdates(FeePaymentSchema);
applySoftDelete(FeePaymentSchema);

export const FeePayment: Model<FeePaymentDoc> = model<FeePaymentDoc>(
  "FeePayment",
  FeePaymentSchema
);

// --- Unmatched payments (reconciliation exceptions queue) ------------------
// ~1-3% of PayBill payments have a mistyped or missing account number, and
// Till / bank transfers often carry no reference at all. Never reject the
// money; park it here for a bursar to allocate with a full audit trail.
export interface UnmatchedPaymentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  channelId: Types.ObjectId | null;
  source: PaymentSource;
  externalReference: string | null;
  accountReference: string;
  amount: number;
  payerName: string;
  payerPhone: EncryptedField | null;
  reason: string;
  status: "pending" | "allocated" | "ignored";
  allocatedPaymentId: Types.ObjectId | null;
  resolvedById: Types.ObjectId | null;
  resolvedAt: Date | null;
  resolutionNotes: string;
  receivedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const UnmatchedPaymentSchema = new Schema<UnmatchedPaymentDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    channelId: {
      type: Schema.Types.ObjectId,
      ref: "FeePaymentChannel",
      default: null,
    },
    source: { type: String, required: true },
    externalReference: { type: String, default: null },
    accountReference: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    payerName: { type: String, default: "" },
    payerPhone: encryptedPathOptions(),
    reason: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "allocated", "ignored"],
      default: "pending",
      index: true,
    },
    allocatedPaymentId: { type: Schema.Types.ObjectId, default: null },
    resolvedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    resolvedAt: { type: Date, default: null },
    resolutionNotes: { type: String, default: "" },
    receivedAt: { type: Date, required: true, default: () => new Date() },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

UnmatchedPaymentSchema.index(
  { schoolId: 1, source: 1, externalReference: 1 },
  {
    unique: true,
    partialFilterExpression: {
      externalReference: { $type: "string" },
      source: { $type: "string" },
    },
  }
);
applyEncryptedUpdates(UnmatchedPaymentSchema);
applySoftDelete(UnmatchedPaymentSchema);

export const UnmatchedPayment: Model<UnmatchedPaymentDoc> =
  model<UnmatchedPaymentDoc>("UnmatchedPayment", UnmatchedPaymentSchema);

// --- M-Pesa STK Push checkout requests -------------------------------------
// STK callbacks do not echo the account reference, so the initiating request
// is recorded here and the callback is only applied to a checkout we issued.
export interface MpesaCheckoutRequestDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  channelId: Types.ObjectId;
  invoiceId: Types.ObjectId;
  checkoutRequestId: string;
  merchantRequestId: string;
  amount: number;
  phone: EncryptedField | null;
  status: "pending" | "completed" | "failed";
  resultCode: string | null;
  resultDesc: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const MpesaCheckoutRequestSchema = new Schema<MpesaCheckoutRequestDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    channelId: {
      type: Schema.Types.ObjectId,
      ref: "FeePaymentChannel",
      required: true,
    },
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "FeeInvoice",
      required: true,
    },
    checkoutRequestId: { type: String, required: true },
    merchantRequestId: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    phone: encryptedPathOptions(),
    status: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "pending",
      index: true,
    },
    resultCode: { type: String, default: null },
    resultDesc: { type: String, default: null },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

MpesaCheckoutRequestSchema.index(
  { schoolId: 1, checkoutRequestId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
applyEncryptedUpdates(MpesaCheckoutRequestSchema);
applySoftDelete(MpesaCheckoutRequestSchema);

export const MpesaCheckoutRequest: Model<MpesaCheckoutRequestDoc> =
  model<MpesaCheckoutRequestDoc>(
    "MpesaCheckoutRequest",
    MpesaCheckoutRequestSchema
  );
