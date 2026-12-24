import { z } from "zod";
import { objectId, phone, strongPassword } from "./common.js";

// --- Self-service (/me) ---------------------------------------------------
// Every signed-in member edits their own account here. Role-specific records
// (Student / Teacher / …) stay with the school; only the account is editable.

export const updateMyProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    // Empty string clears the number.
    phone: z.union([phone, z.literal("")]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });
export type UpdateMyProfileInput = z.infer<typeof updateMyProfileSchema>;

export const changeMyPasswordSchema = z
  .object({
    // Optional for accounts created with Google that never set a password.
    currentPassword: z.string().min(1).max(128).optional(),
    newPassword: strongPassword,
  })
  .strict();
export type ChangeMyPasswordInput = z.infer<typeof changeMyPasswordSchema>;

// Inclusive date range for own-scope reads. Both ends optional; the API
// defaults to the last 90 days.
export const dateRangeQuery = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "`from` must be on or before `to`.",
    path: ["from"],
  });
export type DateRangeQuery = z.infer<typeof dateRangeQuery>;

// Pages that may start a Stripe checkout and receive the user back.
export const CHECKOUT_RETURN_PAGES = ["my-fees", "child", "fees"] as const;
export const studentCheckoutSchema = z
  .object({
    returnTo: z.enum(CHECKOUT_RETURN_PAGES).default("my-fees"),
  })
  .strict();
export type StudentCheckoutInput = z.infer<typeof studentCheckoutSchema>;

export const studentRecordParams = z.object({ id: objectId }).strict();
export const studentInvoiceParams = z
  .object({ id: objectId, invoiceId: objectId })
  .strict();
export const studentPaymentParams = z
  .object({ id: objectId, paymentId: objectId })
  .strict();

export const reportCardQuery = z.object({ examId: objectId }).strict();
export type ReportCardQuery = z.infer<typeof reportCardQuery>;
