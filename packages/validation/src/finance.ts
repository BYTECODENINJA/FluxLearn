import { z } from "zod";
import { objectId, paginationQuery, patchSchema } from "./common.js";

// --- Fee structure --------------------------------------------------------
const feeItem = z
  .object({
    name: z.string().trim().min(1).max(80),
    amount: z.coerce.number().nonnegative(),
    description: z.string().trim().max(240).optional().default(""),
  })
  .strict();

export const feeFrequency = z.enum([
  "one_time",
  "monthly",
  "quarterly",
  "yearly",
]);

export const createFeeStructureSchema = z
  .object({
    academicYearId: objectId,
    name: z.string().trim().min(2).max(120),
    classId: objectId.optional(),
    frequency: feeFrequency,
    dueDayOfPeriod: z.coerce.number().int().min(1).max(31).default(5),
    items: z.array(feeItem).min(1),
    description: z.string().trim().max(500).optional().default(""),
  })
  .strict();
export type CreateFeeStructureInput = z.infer<typeof createFeeStructureSchema>;

export const updateFeeStructureSchema = patchSchema(createFeeStructureSchema);
export type UpdateFeeStructureInput = z.infer<typeof updateFeeStructureSchema>;

export const listFeeStructuresQuery = paginationQuery.extend({
  academicYearId: objectId.optional(),
});

// --- Fee invoice ----------------------------------------------------------
export const generateInvoicesSchema = z
  .object({
    feeStructureId: objectId,
    periodKey: z.string().trim().min(1).max(20), // e.g. "2026-06" or "annual"
    studentIds: z.array(objectId).optional(),
    sectionId: objectId.optional(),
    dueDate: z.coerce.date(),
  })
  .strict()
  .refine((v) => Boolean(v.studentIds?.length) || Boolean(v.sectionId), {
    message: "Provide either studentIds or sectionId",
  });
export type GenerateInvoicesInput = z.infer<typeof generateInvoicesSchema>;

export const listFeeInvoicesQuery = paginationQuery.extend({
  studentId: objectId.optional(),
  academicYearId: objectId.optional(),
  status: z
    .enum(["pending", "partial", "paid", "waived", "cancelled"])
    .optional(),
});

export const waiveInvoiceSchema = z
  .object({
    amount: z.coerce.number().positive(),
    reason: z.string().trim().min(2).max(500),
  })
  .strict();
export type WaiveInvoiceInput = z.infer<typeof waiveInvoiceSchema>;

// --- Fee payment ----------------------------------------------------------
// Kenya-first methods: M-Pesa PayBill / STK Push alongside cash, cheques and
// bank transfers. `online` is kept for legacy records.
export const paymentMethod = z.enum([
  "mpesa_paybill",
  "mpesa_stk",
  "cash",
  "bank_transfer",
  "online",
  "cheque",
  "other",
]);

export const createPaymentSchema = z
  .object({
    invoiceId: objectId,
    amount: z.coerce.number().positive(),
    method: paymentMethod,
    reference: z.string().trim().max(120).optional().default(""),
    receivedAt: z.coerce.date().optional(),
    notes: z.string().trim().max(500).optional().default(""),
    channelId: objectId.optional(),
    payerPhone: z.string().trim().max(30).optional(),
  })
  .strict();
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const listFeePaymentsQuery = paginationQuery.extend({
  studentId: objectId.optional(),
  invoiceId: objectId.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

// --- School-owned payment channels ----------------------------------------
// Credentials stay server-side and encrypted at rest; public instructions
// (PayBill / Till / bank account) are the only parts returned to parents.
export const channelKind = z.enum([
  "mpesa_paybill",
  "mpesa_till",
  "bank_account",
]);

export const channelCredentialsSchema = z
  .object({
    // Daraja (M-Pesa): consumerKey, consumerSecret, passkey.
    consumerKey: z.string().trim().min(1).optional(),
    consumerSecret: z.string().trim().min(1).optional(),
    passkey: z.string().trim().min(1).optional(),
    // Bank IPN / statement feed: apiKey, webhookSecret.
    apiKey: z.string().trim().min(1).optional(),
    webhookSecret: z.string().trim().min(1).optional(),
  })
  .strict();

const channelBaseShape = {
  kind: channelKind,
  label: z.string().trim().min(2).max(100),
  isActive: z.boolean().default(true),
  currency: z.string().trim().length(3).default("KES"),
  // Public payment details shown on invoices / parent portal.
  paybillNumber: z
    .string()
    .trim()
    .regex(/^\d{4,12}$/u, "PayBill must be 4-12 digits")
    .optional(),
  tillNumber: z
    .string()
    .trim()
    .regex(/^\d{4,12}$/u, "Till must be 4-12 digits")
    .optional(),
  bankName: z.string().trim().min(2).max(100).optional(),
  accountNumber: z.string().trim().min(4).max(50).optional(),
  branch: z.string().trim().max(100).optional(),
  swiftCode: z.string().trim().max(20).optional(),
  instructions: z.string().trim().max(500).optional().default(""),
  stkPushEnabled: z.boolean().default(false),
  credentials: channelCredentialsSchema.optional(),
};

const channelBaseObject = z.object(channelBaseShape).strict();

export const createPaymentChannelSchema = channelBaseObject.superRefine(
  (v, ctx) => {
    if (v.kind === "mpesa_paybill" && !v.paybillNumber) {
      ctx.addIssue({
        code: "custom",
        path: ["paybillNumber"],
        message: "PayBill number is required for mpesa_paybill",
      });
    }
    if (v.kind === "mpesa_till" && !v.tillNumber) {
      ctx.addIssue({
        code: "custom",
        path: ["tillNumber"],
        message: "Till number is required for mpesa_till",
      });
    }
    if (v.kind === "bank_account" && (!v.bankName || !v.accountNumber)) {
      ctx.addIssue({
        code: "custom",
        path: ["accountNumber"],
        message: "Bank name and account number are required for bank_account",
      });
    }
    if (v.stkPushEnabled && v.kind !== "mpesa_paybill") {
      ctx.addIssue({
        code: "custom",
        path: ["stkPushEnabled"],
        message: "STK Push requires an M-Pesa PayBill channel",
      });
    }
  }
);
export type CreatePaymentChannelInput = z.infer<
  typeof createPaymentChannelSchema
>;

export const updatePaymentChannelSchema = patchSchema(channelBaseObject);
export type UpdatePaymentChannelInput = z.infer<
  typeof updatePaymentChannelSchema
>;

// --- Reconciliation -------------------------------------------------------
export const allocateUnmatchedSchema = z
  .object({
    invoiceId: objectId,
    amount: z.coerce.number().positive().optional(),
  })
  .strict();

export const ignoreUnmatchedSchema = z
  .object({
    reason: z.string().trim().min(2).max(500),
  })
  .strict();

export const statementRowSchema = z
  .object({
    amount: z.coerce.number().positive(),
    reference: z.string().trim().max(120).optional().default(""),
    payerName: z.string().trim().max(120).optional().default(""),
    payerPhone: z.string().trim().max(30).optional(),
    receivedAt: z.coerce.date().optional(),
  })
  .strict();

export const statementImportSchema = z
  .object({
    channelId: objectId.optional(),
    rows: z.array(statementRowSchema).min(1).max(1000),
  })
  .strict();

export const stkPushSchema = z
  .object({
    invoiceId: objectId,
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s-]{9,18}$/u, "must be a Kenyan phone number"),
  })
  .strict();
