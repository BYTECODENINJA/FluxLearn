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
export const paymentMethod = z.enum([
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
  })
  .strict();
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const listFeePaymentsQuery = paginationQuery.extend({
  studentId: objectId.optional(),
  invoiceId: objectId.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
