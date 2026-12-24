// Fee payment recording and reconciliation engine.
//
// All incoming money - manual cash, cheques, M-Pesa PayBill / STK callbacks,
// bank IPNs and statement imports - flows through here so that:
//   * invoices are credited with a race-safe balance guard,
//   * provider transactions are idempotent by (school, source, externalRef),
//   * unmatched payments go to a review queue instead of being lost,
//   * cheques / clearing instruments only credit the invoice once cleared,
//   * every mutation is audit logged and tenant scoped.

import { createHash } from "node:crypto";
import type { Types } from "mongoose";
import { decryptIfPresent, encryptField } from "@fluxlearn/db";
import {
  FeeInvoice,
  FeePayment,
  FeePaymentChannel,
  Student,
  UnmatchedPayment,
  type FeeInvoiceDoc,
  type FeePaymentChannelDoc,
  type FeePaymentDoc,
  type PaymentMethod,
  type PaymentSource,
  type PaymentStatus,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { AppError } from "../../utils/envelope.js";
import { receiptNumber } from "../../modules/fees/_number.js";
import { auditLogger } from "../audit.service.js";
import { normalizeReference } from "./channels.js";

type AuditMeta = Pick<TenantContext, "ip" | "userAgent" | "requestId">;

/** Atomically apply `amount` to an invoice, refusing overpayment or closed invoices. */
export async function creditInvoice(
  ctx: TenantContext,
  invoiceId: Types.ObjectId | string,
  amount: number
): Promise<FeeInvoiceDoc | null> {
  return FeeInvoice.findOneAndUpdate(
    {
      _id: invoiceId,
      schoolId: ctx.schoolId,
      deletedAt: null,
      status: { $in: ["pending", "partial"] },
      $expr: {
        $gte: [
          {
            $subtract: [
              "$totalAmount",
              { $add: ["$amountPaid", "$amountWaived"] },
            ],
          },
          amount,
        ],
      },
    },
    [
      {
        $set: {
          amountPaid: { $add: ["$amountPaid", amount] },
          status: {
            $cond: [
              {
                $gte: [
                  { $add: ["$amountPaid", "$amountWaived", amount] },
                  "$totalAmount",
                ],
              },
              "paid",
              "partial",
            ],
          },
          updatedAt: "$$NOW",
          updatedBy: ctx.userId,
        },
      },
    ],
    { new: true, updatePipeline: true }
  );
}

/** Compensating credit reversal when payment creation fails after a credit. */
async function rollbackCredit(
  ctx: TenantContext,
  invoiceId: Types.ObjectId,
  amount: number
): Promise<void> {
  await FeeInvoice.findOneAndUpdate(
    { _id: invoiceId, schoolId: ctx.schoolId, deletedAt: null },
    [
      {
        $set: {
          amountPaid: { $max: [0, { $subtract: ["$amountPaid", amount] }] },
          status: {
            $cond: [
              {
                $gte: [
                  { $add: ["$amountPaid", "$amountWaived", -amount] },
                  "$totalAmount",
                ],
              },
              "paid",
              { $cond: [{ $gt: ["$amountPaid", 0] }, "partial", "pending"] },
            ],
          },
          updatedAt: "$$NOW",
          updatedBy: ctx.userId,
        },
      },
    ],
    { updatePipeline: true }
  );
}

export interface RecordPaymentInput {
  invoiceId: Types.ObjectId;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  receivedAt?: Date;
  channelId?: Types.ObjectId | null;
  payerPhone?: string | null;
  externalReference?: string | null;
  source?: PaymentSource;
  status?: PaymentStatus;
  actorId?: Types.ObjectId | null;
  actorRole?: string;
  meta?: AuditMeta;
}

export async function recordPayment(
  ctx: TenantContext,
  input: RecordPaymentInput
): Promise<{ payment: FeePaymentDoc; invoice: FeeInvoiceDoc }> {
  const source: PaymentSource = input.source ?? "manual";
  const status: PaymentStatus =
    input.status ??
    (input.method === "cheque" ? "pending_clearing" : "confirmed");

  // Idempotency for provider-delivered transactions.
  if (input.externalReference) {
    const existing = await withTenant(FeePayment, ctx).findOne({
      source,
      externalReference: input.externalReference,
    });
    if (existing) {
      const invoice = await withTenant(FeeInvoice, ctx).findById(
        existing.invoiceId.toString()
      );
      if (invoice) return { payment: existing, invoice };
    }
  }

  const invoice = await withTenant(FeeInvoice, ctx).findById(
    input.invoiceId.toString()
  );
  if (!invoice) throw new AppError("NOT_FOUND", "Invoice not found.", 404);
  if (invoice.status !== "pending" && invoice.status !== "partial") {
    throw new AppError("VALIDATION_ERROR", "This invoice cannot be paid.", 400);
  }
  const remaining =
    invoice.totalAmount - invoice.amountPaid - invoice.amountWaived;
  if (status === "confirmed" && input.amount > remaining) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Payment exceeds remaining balance (${remaining}).`,
      400
    );
  }

  const before = invoice.toObject();

  // Clearing instruments (cheques, uncleared deposits) are recorded now but
  // only credit the invoice when they actually clear.
  let credited: FeeInvoiceDoc = invoice;
  if (status === "confirmed") {
    const updated = await creditInvoice(ctx, invoice._id, input.amount);
    if (!updated) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Payment exceeds remaining balance (${remaining}).`,
        400
      );
    }
    credited = updated;
  }

  try {
    const payment = await withTenant(FeePayment, ctx).create({
      invoiceId: invoice._id,
      studentId: invoice.studentId,
      amount: input.amount,
      method: input.method,
      reference: input.reference ?? "",
      externalReference: input.externalReference ?? undefined,
      source,
      status,
      channelId: input.channelId ?? null,
      payerPhone: input.payerPhone ? encryptField(input.payerPhone) : undefined,
      clearedAt: status === "confirmed" ? new Date() : null,
      receivedAt: input.receivedAt ?? new Date(),
      receiptNumber: receiptNumber(),
      receivedById: ctx.userId,
      notes: input.notes ?? "",
    });
    await auditLogger.log(
      {
        schoolId: ctx.schoolId,
        actorId: input.actorId ?? ctx.userId,
        actorRoleAtTime: input.actorRole ?? ctx.role,
        action: "fee.collect",
        resource: "fee_payment",
        resourceId: payment._id,
        before,
        after: {
          paymentId: payment._id.toString(),
          invoiceId: invoice._id.toString(),
          amount: payment.amount,
          method: payment.method,
          source: payment.source,
          status: payment.status,
          receiptNumber: payment.receiptNumber,
          invoice: {
            _id: credited._id,
            status: credited.status,
            amountPaid: credited.amountPaid,
            totalAmount: credited.totalAmount,
          },
        },
        metadata: {
          channelId: input.channelId?.toString() ?? null,
          externalReference: input.externalReference ?? null,
        },
      },
      input.meta ?? ctx
    );
    return { payment, invoice: credited };
  } catch (err) {
    if (status === "confirmed")
      await rollbackCredit(ctx, invoice._id, input.amount);
    throw err;
  }
}

export interface IncomingPaymentInput {
  source: PaymentSource;
  method: PaymentMethod;
  amount: number;
  accountReference?: string;
  externalReference?: string | null;
  channelId?: Types.ObjectId | null;
  payerPhone?: string | null;
  payerName?: string | null;
  receivedAt?: Date;
  notes?: string;
  actorId?: Types.ObjectId | null;
  actorRole?: string;
  meta?: AuditMeta;
}

async function parkUnmatched(
  ctx: TenantContext,
  input: IncomingPaymentInput,
  reason: string
): Promise<FeePaymentDoc | null> {
  if (input.externalReference) {
    const existing = await withTenant(UnmatchedPayment, ctx).findOne({
      source: input.source,
      externalReference: input.externalReference,
    });
    if (existing) return null;
  }
  try {
    const doc = await withTenant(UnmatchedPayment, ctx).create({
      channelId: input.channelId ?? null,
      source: input.source,
      externalReference: input.externalReference ?? undefined,
      accountReference: input.accountReference ?? "",
      amount: input.amount,
      payerName: input.payerName ?? "",
      payerPhone: input.payerPhone ? encryptField(input.payerPhone) : undefined,
      reason,
      receivedAt: input.receivedAt ?? new Date(),
    });
    await auditLogger.log(
      {
        schoolId: ctx.schoolId,
        actorId: input.actorId ?? ctx.userId,
        actorRoleAtTime: input.actorRole ?? ctx.role,
        action: "fee.unmatched",
        resource: "unmatched_payment",
        resourceId: doc._id,
        after: {
          amount: doc.amount,
          source: doc.source,
          reason: doc.reason,
          accountReference: doc.accountReference,
        },
      },
      input.meta ?? ctx
    );
    return null;
  } catch (err) {
    // Unique index absorbed a concurrent duplicate callback.
    if ((err as { code?: number }).code === 11000) return null;
    throw err;
  }
}

/**
 * Match an incoming M-Pesa / bank payment to an invoice by its short
 * paymentRef or the student's admission number. Anything ambiguous goes to
 * the unmatched review queue; money is never silently dropped.
 */
export async function ingestIncomingPayment(
  ctx: TenantContext,
  input: IncomingPaymentInput
): Promise<{
  matched: boolean;
  duplicate: boolean;
  payment: FeePaymentDoc | null;
}> {
  // Fast idempotency check before touching any invoice balance.
  if (input.externalReference) {
    const existing = await withTenant(FeePayment, ctx).findOne({
      source: input.source,
      externalReference: input.externalReference,
    });
    if (existing) return { matched: true, duplicate: true, payment: existing };
    const parked = await withTenant(UnmatchedPayment, ctx).findOne({
      source: input.source,
      externalReference: input.externalReference,
    });
    if (parked) return { matched: false, duplicate: true, payment: null };
  }

  const normalized = normalizeReference(input.accountReference ?? "");
  let invoice: FeeInvoiceDoc | null = null;
  let matchReason = "";

  if (normalized) {
    invoice = await withTenant(FeeInvoice, ctx).findOne({
      paymentRef: normalized,
      status: { $in: ["pending", "partial"] },
    });
    if (invoice) matchReason = "paymentRef";
  }

  if (!invoice && normalized) {
    const student = await withTenant(Student, ctx).findOne({
      $or: [
        { admissionNumber: input.accountReference },
        { admissionNumber: normalized },
      ],
    });
    if (student) {
      invoice = await withTenant(FeeInvoice, ctx)
        .find({
          studentId: student._id,
          status: { $in: ["pending", "partial"] },
        })
        .sort({ dueDate: 1 })
        .limit(1)
        .then((rows) => rows[0] ?? null);
      if (invoice) matchReason = "admissionNumber";
    }
  }

  if (!invoice) {
    await parkUnmatched(
      ctx,
      input,
      normalized
        ? "No open invoice matched this reference"
        : "No account reference supplied"
    );
    return { matched: false, duplicate: false, payment: null };
  }

  const remaining =
    invoice.totalAmount - invoice.amountPaid - invoice.amountWaived;
  if (input.amount > remaining) {
    await parkUnmatched(
      ctx,
      input,
      `Amount exceeds remaining balance (${remaining}) on ${invoice.invoiceNumber}`
    );
    return { matched: false, duplicate: false, payment: null };
  }

  const { payment } = await recordPayment(ctx, {
    invoiceId: invoice._id,
    amount: input.amount,
    method: input.method,
    reference: input.accountReference ?? "",
    externalReference: input.externalReference ?? null,
    source: input.source,
    channelId: input.channelId ?? null,
    payerPhone: input.payerPhone ?? null,
    receivedAt: input.receivedAt ?? new Date(),
    notes: input.notes ?? `Matched by ${matchReason}`,
    meta: input.meta,
    actorId: input.actorId,
    actorRole: input.actorRole,
  });
  return { matched: true, duplicate: false, payment };
}

export async function allocateUnmatched(
  ctx: TenantContext,
  unmatchedId: Types.ObjectId,
  invoiceId: Types.ObjectId,
  amount?: number,
  meta?: AuditMeta
): Promise<{ payment: FeePaymentDoc; invoice: FeeInvoiceDoc }> {
  const entry = await withTenant(UnmatchedPayment, ctx).findById(
    unmatchedId.toString()
  );
  if (!entry)
    throw new AppError("NOT_FOUND", "Unmatched payment not found.", 404);
  if (entry.status !== "pending") {
    throw new AppError(
      "CONFLICT",
      "This payment has already been resolved.",
      409
    );
  }
  const channel: FeePaymentChannelDoc | null = entry.channelId
    ? await withTenant(FeePaymentChannel, ctx).findById(
        entry.channelId.toString()
      )
    : null;
  const method: PaymentMethod =
    channel?.kind === "mpesa_paybill"
      ? "mpesa_paybill"
      : channel?.kind === "mpesa_till"
        ? "mpesa_stk"
        : "bank_transfer";

  const result = await recordPayment(ctx, {
    invoiceId,
    amount: amount ?? entry.amount,
    method,
    reference: entry.accountReference,
    externalReference: entry.externalReference ?? undefined,
    source: "unmatched_allocation",
    channelId: entry.channelId,
    payerPhone: decryptIfPresent(entry.payerPhone),
    receivedAt: entry.receivedAt,
    notes: "Allocated from unmatched payments queue",
    meta,
  });

  entry.status = "allocated";
  entry.allocatedPaymentId = result.payment._id;
  entry.resolvedById = ctx.userId;
  entry.resolvedAt = new Date();
  entry.updatedBy = ctx.userId;
  await entry.save();
  await auditLogger.log(
    {
      schoolId: ctx.schoolId,
      actorId: ctx.userId,
      actorRoleAtTime: ctx.role,
      action: "fee.unmatched.allocate",
      resource: "unmatched_payment",
      resourceId: entry._id,
      after: {
        invoiceId: invoiceId.toString(),
        paymentId: result.payment._id.toString(),
        amount: result.payment.amount,
      },
    },
    meta ?? ctx
  );
  return result;
}

export async function clearPendingPayment(
  ctx: TenantContext,
  paymentId: Types.ObjectId,
  auditMeta?: AuditMeta
): Promise<{ payment: FeePaymentDoc; invoice: FeeInvoiceDoc }> {
  const payment = await withTenant(FeePayment, ctx).findById(
    paymentId.toString()
  );
  if (!payment) throw new AppError("NOT_FOUND", "Payment not found.", 404);
  if (payment.status !== "pending_clearing") {
    throw new AppError("CONFLICT", "Payment is not pending clearing.", 409);
  }
  const updatedInvoice = await creditInvoice(
    ctx,
    payment.invoiceId,
    payment.amount
  );
  if (!updatedInvoice) {
    throw new AppError(
      "CONFLICT",
      "Invoice cannot accept this payment (paid, waived or cancelled).",
      409
    );
  }
  payment.status = "confirmed";
  payment.clearedAt = new Date();
  payment.updatedBy = ctx.userId;
  await payment.save();
  await auditLogger.log(
    {
      schoolId: ctx.schoolId,
      actorId: ctx.userId,
      actorRoleAtTime: ctx.role,
      action: "fee.collect.clear",
      resource: "fee_payment",
      resourceId: payment._id,
      after: {
        invoiceId: updatedInvoice._id.toString(),
        amount: payment.amount,
        status: "confirmed",
      },
    },
    auditMeta ?? ctx
  );
  return { payment, invoice: updatedInvoice };
}

export async function bouncePendingPayment(
  ctx: TenantContext,
  paymentId: Types.ObjectId,
  reason: string,
  auditMeta?: AuditMeta
): Promise<FeePaymentDoc> {
  const payment = await withTenant(FeePayment, ctx).findById(
    paymentId.toString()
  );
  if (!payment) throw new AppError("NOT_FOUND", "Payment not found.", 404);
  if (payment.status !== "pending_clearing") {
    throw new AppError("CONFLICT", "Payment is not pending clearing.", 409);
  }
  payment.status = "reversed";
  payment.notes = `${payment.notes ? payment.notes + "\n" : ""}Bounced: ${reason}`;
  payment.updatedBy = ctx.userId;
  await payment.save();
  await auditLogger.log(
    {
      schoolId: ctx.schoolId,
      actorId: ctx.userId,
      actorRoleAtTime: ctx.role,
      action: "fee.collect.bounce",
      resource: "fee_payment",
      resourceId: payment._id,
      after: { amount: payment.amount, reason, status: "reversed" },
    },
    auditMeta ?? ctx
  );
  return payment;
}

export interface StatementRow {
  amount: number;
  reference?: string;
  payerName?: string;
  payerPhone?: string;
  receivedAt?: Date;
}

export async function importStatement(
  ctx: TenantContext,
  rows: StatementRow[],
  channelId?: Types.ObjectId,
  auditMeta?: AuditMeta
): Promise<{ matched: number; unmatched: number; duplicates: number }> {
  const channel: FeePaymentChannelDoc | null = channelId
    ? await withTenant(FeePaymentChannel, ctx).findById(channelId.toString())
    : null;
  const method: PaymentMethod =
    channel?.kind === "mpesa_paybill"
      ? "mpesa_paybill"
      : channel?.kind === "mpesa_till"
        ? "mpesa_stk"
        : "bank_transfer";

  let matched = 0;
  let unmatched = 0;
  let duplicates = 0;
  for (const [index, row] of rows.entries()) {
    // Deterministic key so re-importing the same statement is idempotent even
    // when the bank provides no transaction ID; the row index allows two
    // identical genuine payments on the same day in one statement.
    const externalReference = `STMT-${createHash("sha256")
      .update(
        [
          (row.receivedAt ?? new Date()).toISOString().slice(0, 10),
          index,
          row.amount,
          row.reference ?? "",
          row.payerName ?? "",
        ].join("|")
      )
      .digest("hex")
      .slice(0, 24)}`;
    const result = await ingestIncomingPayment(ctx, {
      source: "statement_import",
      method,
      amount: row.amount,
      accountReference: row.reference ?? "",
      externalReference,
      channelId: channelId ?? null,
      payerName: row.payerName ?? null,
      payerPhone: row.payerPhone ?? null,
      receivedAt: row.receivedAt,
      notes: channel
        ? `Statement import: ${channel.label}`
        : "Statement import",
      meta: auditMeta,
    });
    if (result.duplicate) duplicates++;
    else if (result.matched) matched++;
    else unmatched++;
  }
  return { matched, unmatched, duplicates };
}
