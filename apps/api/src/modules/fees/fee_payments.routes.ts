import { Router, type Request, type RequestHandler } from "express";
import { Types } from "mongoose";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  allocateUnmatchedSchema,
  createPaymentSchema,
  ignoreUnmatchedSchema,
  listFeePaymentsQuery,
  statementImportSchema,
} from "@fluxlearn/validation/finance";
import { FeePayment, UnmatchedPayment } from "@fluxlearn/db";
import { paramId, tenantId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import {
  allocateUnmatched,
  bouncePendingPayment,
  clearPendingPayment,
  importStatement,
  ingestIncomingPayment,
  recordPayment,
} from "../../services/payments/reconcile.js";
import { verifyCallbackToken } from "../../services/payments/channels.js";
import { ok, AppError } from "../../utils/envelope.js";
import { logger } from "../../utils/logger.js";
import type { TenantContext } from "../../types/context.js";

export const feePaymentsRouter: Router = Router();
feePaymentsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

feePaymentsRouter.get(
  "/",
  requirePermission("fee:read:tenant"),
  validate({ query: listFeePaymentsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, studentId, invoiceId, from, to } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          studentId?: string;
          invoiceId?: string;
          from?: Date;
          to?: Date;
        };
      const filter: Record<string, unknown> = {};
      if (studentId) filter.studentId = new Types.ObjectId(studentId);
      if (invoiceId) filter.invoiceId = new Types.ObjectId(invoiceId);
      if (from || to) {
        filter.receivedAt = {
          ...(from ? { $gte: from } : {}),
          ...(to ? { $lte: to } : {}),
        };
      }
      const skip = (page - 1) * pageSize;
      const repo = withTenant(FeePayment, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ receivedAt: -1 }).skip(skip).limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(
        ok(
          items.map((d) => d.toJSON()),
          {
            pagination: {
              page,
              pageSize,
              total,
              totalPages: Math.max(1, Math.ceil(total / pageSize)),
            },
          }
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

// Manual collection at the bursar's office: cash, bank transfer, cheque or
// an M-Pesa payment confirmed from the school's own statement / SMS.
feePaymentsRouter.post(
  "/",
  requirePermission("fee:collect"),
  validate({ body: createPaymentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        invoiceId: string;
        amount: number;
        method:
          | "mpesa_paybill"
          | "mpesa_stk"
          | "cash"
          | "bank_transfer"
          | "online"
          | "cheque"
          | "other";
        reference?: string;
        receivedAt?: Date;
        notes?: string;
        channelId?: string;
        payerPhone?: string;
      };
      const result = await recordPayment(ctx, {
        invoiceId: new Types.ObjectId(body.invoiceId),
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        receivedAt: body.receivedAt,
        notes: body.notes,
        channelId: body.channelId ? new Types.ObjectId(body.channelId) : null,
        payerPhone: body.payerPhone,
        meta: meta(req),
      });
      res.status(201).json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

// Cheque / bank clearing lifecycle: a cheque never credits the invoice until
// the school's bank confirms it has cleared.
feePaymentsRouter.post(
  "/:id/clear",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const result = await clearPendingPayment(
        req.ctx!,
        paramId(req),
        meta(req)
      );
      res.json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

feePaymentsRouter.post(
  "/:id/bounce",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const reason =
        typeof req.body?.reason === "string" && req.body.reason.trim()
          ? req.body.reason.trim().slice(0, 500)
          : "Instrument returned by bank";
      const payment = await bouncePendingPayment(
        req.ctx!,
        paramId(req),
        reason,
        meta(req)
      );
      res.json(ok(payment));
    } catch (err) {
      next(err);
    }
  }
);

// Upload rows parsed from a M-Pesa / bank statement CSV (banks without an API).
feePaymentsRouter.post(
  "/statement-import",
  requirePermission("fee:collect"),
  validate({ body: statementImportSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        channelId?: string;
        rows: {
          amount: number;
          reference?: string;
          payerName?: string;
          payerPhone?: string;
          receivedAt?: Date;
        }[];
      };
      const result = await importStatement(
        ctx,
        body.rows,
        body.channelId ? new Types.ObjectId(body.channelId) : undefined,
        meta(req)
      );
      res.json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

feePaymentsRouter.get(
  "/unmatched",
  requirePermission("fee:read:tenant"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const status =
        req.query.status === "pending" || req.query.status === "ignored"
          ? req.query.status
          : "pending";
      const items = await withTenant(UnmatchedPayment, ctx)
        .find({ status })
        .sort({ receivedAt: -1 })
        .limit(100);
      res.json(ok(items.map((d) => d.toJSON())));
    } catch (err) {
      next(err);
    }
  }
);

feePaymentsRouter.post(
  "/unmatched/:id/allocate",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam, body: allocateUnmatchedSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as { invoiceId: string; amount?: number };
      const result = await allocateUnmatched(
        ctx,
        paramId(req),
        new Types.ObjectId(body.invoiceId),
        body.amount,
        meta(req)
      );
      res.json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

feePaymentsRouter.post(
  "/unmatched/:id/ignore",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam, body: ignoreUnmatchedSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const entry = await withTenant(UnmatchedPayment, ctx).findById(
        paramId(req).toString()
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
      const { reason } = req.body as { reason: string };
      entry.status = "ignored";
      entry.resolvedById = ctx.userId;
      entry.resolvedAt = new Date();
      entry.resolutionNotes = reason;
      entry.updatedBy = ctx.userId;
      await entry.save();
      await auditLogger.log(
        {
          schoolId: tenantId(ctx),
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee.unmatched.ignore",
          resource: "unmatched_payment",
          resourceId: entry._id,
          after: { reason },
        },
        meta(req)
      );
      res.json(ok(entry.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

// ---------------------------------------------------------------------------
// Provider callbacks. Mounted outside requireAuth / CSRF: authenticated solely
// by the per-channel random secret token in the URL path.
// ---------------------------------------------------------------------------
export const paymentWebhooksRouter: Router = Router();
paymentWebhooksRouter.use(generalRateLimit);

function webhookContext(schoolId: Types.ObjectId, req: Request): TenantContext {
  return {
    userId: schoolId,
    schoolId,
    role: "school_admin",
    permissions: new Set(),
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId ?? "",
  };
}

function webhookMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId ?? "",
  };
}

const verifyChannelToken: RequestHandler = async (req, _res, next) => {
  try {
    const channelId = req.params.channelId;
    const token = req.params.token;
    if (
      typeof channelId !== "string" ||
      typeof token !== "string" ||
      !Types.ObjectId.isValid(channelId) ||
      !token
    ) {
      throw new AppError("NOT_FOUND", "Payment webhook not found.", 404);
    }
    const channel = await feePaymentChannelById(channelId);
    if (
      !channel ||
      !channel.isActive ||
      channel.deletedAt ||
      !verifyCallbackToken(channel, token)
    ) {
      throw new AppError("NOT_FOUND", "Payment webhook not found.", 404);
    }
    (req as Request & { paymentChannel?: typeof channel }).paymentChannel =
      channel;
    next();
  } catch (err) {
    next(err);
  }
};

// Lazy import avoids a circular dependency between routes modules.
async function feePaymentChannelById(id: string) {
  const { FeePaymentChannel } = await import("@fluxlearn/db");
  return FeePaymentChannel.findById(id);
}

paymentWebhooksRouter.post(
  "/mpesa/:channelId/:token",
  verifyChannelToken,
  async (req, res) => {
    // Daraja requires a fast acknowledgement; all work is local DB writes.
    const channel = (
      req as Request & {
        paymentChannel?: Awaited<ReturnType<typeof feePaymentChannelById>>;
      }
    ).paymentChannel!;
    const ctx = webhookContext(channel.schoolId, req);
    const body = req.body as Record<string, unknown>;
    try {
      // STK Push callback: Body.stkCallback
      const stk = (body.Body as Record<string, unknown> | undefined)
        ?.stkCallback as Record<string, unknown> | undefined;
      if (stk) {
        await handleStkCallback(ctx, channel, stk, webhookMeta(req));
        res.json({ ResultCode: 0, ResultDesc: "Accepted" });
        return;
      }

      // C2B PayBill / Till confirmation
      const amount = Number(body.TransAmount);
      const transId =
        typeof body.TransID === "string" ? body.TransID.trim() : "";
      if (!Number.isFinite(amount) || amount <= 0 || !transId) {
        res.json({ ResultCode: "0", ResultDesc: "Accepted" });
        return;
      }
      await ingestIncomingPayment(ctx, {
        source: "mpesa_c2b",
        method: channel.kind === "mpesa_till" ? "mpesa_stk" : "mpesa_paybill",
        amount,
        accountReference:
          typeof body.BillRefNumber === "string" ? body.BillRefNumber : "",
        externalReference: transId,
        channelId: channel._id,
        payerPhone: typeof body.MSISDN === "string" ? body.MSISDN : null,
        payerName: [body.FirstName, body.MiddleName, body.LastName]
          .filter((p) => typeof p === "string" && p.trim())
          .join(" "),
        receivedAt: parseDarajaTime(body.TransTime),
        actorId: null,
        actorRole: "system_webhook",
        meta: webhookMeta(req),
      });
      res.json({ ResultCode: "0", ResultDesc: "Accepted" });
    } catch (err) {
      logger.error({ err, channelId: channel._id }, "mpesa callback failed");
      res.json({ ResultCode: "0", ResultDesc: "Accepted" });
    }
  }
);

async function handleStkCallback(
  ctx: TenantContext,
  channel: NonNullable<Awaited<ReturnType<typeof feePaymentChannelById>>>,
  stk: Record<string, unknown>,
  m: ReturnType<typeof webhookMeta>
): Promise<void> {
  const { MpesaCheckoutRequest } = await import("@fluxlearn/db");
  const checkoutRequestId = String(stk.CheckoutRequestID ?? "");
  const resultCode = String(stk.ResultCode ?? "");
  const resultDesc = String(stk.ResultDesc ?? "");
  const checkout = await withTenant(MpesaCheckoutRequest, ctx).findOne({
    checkoutRequestId,
    channelId: channel._id,
  });
  if (!checkout || checkout.status !== "pending") return;

  if (resultCode !== "0") {
    checkout.status = "failed";
    checkout.resultCode = resultCode;
    checkout.resultDesc = resultDesc;
    checkout.updatedBy = ctx.userId;
    await checkout.save();
    return;
  }

  const items =
    ((stk.CallbackMetadata as Record<string, unknown> | undefined)?.Item as
      { Name: string; Value: unknown }[] | undefined) ?? [];
  const field = (name: string) => items.find((i) => i.Name === name)?.Value;
  const receipt = String(field("MpesaReceiptNumber") ?? "");
  const amount = Number(field("Amount"));
  if (!receipt || !Number.isFinite(amount) || amount !== checkout.amount) {
    logger.warn({ checkoutRequestId }, "STK callback amount/receipt mismatch");
    return;
  }

  // Only apply to a checkout we issued, for the exact amount we requested.
  const { FeeInvoice } = await import("@fluxlearn/db");
  const invoice = await withTenant(FeeInvoice, ctx).findById(
    checkout.invoiceId.toString()
  );
  await ingestIncomingPayment(ctx, {
    source: "mpesa_stk",
    method: "mpesa_stk",
    amount,
    accountReference: invoice?.paymentRef ?? "",
    externalReference: receipt,
    channelId: channel._id,
    payerPhone: field("PhoneNumber") ? String(field("PhoneNumber")) : null,
    notes: `STK Push ${checkoutRequestId}`,
    actorId: null,
    actorRole: "system_webhook",
    meta: m,
  });
  checkout.status = "completed";
  checkout.resultCode = resultCode;
  checkout.resultDesc = resultDesc;
  checkout.updatedBy = ctx.userId;
  await checkout.save();
}

function parseDarajaTime(value: unknown): Date | undefined {
  if (typeof value !== "string" || !/^\d{14}$/u.test(value)) return undefined;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(8, 10)}:${value.slice(10, 12)}:${value.slice(12, 14)}+03:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Normalised bank IPN adapter. Each bank (Equity Jenga, KCB Buni, Co-op, ...)
// has its own envelope; map it to these fields at the edge before posting here.
paymentWebhooksRouter.post(
  "/bank/:channelId/:token",
  verifyChannelToken,
  async (req, res) => {
    const channel = (
      req as Request & {
        paymentChannel?: Awaited<ReturnType<typeof feePaymentChannelById>>;
      }
    ).paymentChannel!;
    const ctx = webhookContext(channel.schoolId, req);
    const body = req.body as Record<string, unknown>;
    try {
      const amount = Number(body.amount ?? body.Amount);
      const reference =
        typeof (body.reference ?? body.accountNumber ?? body.AccountNumber) ===
        "string"
          ? String(body.reference ?? body.accountNumber ?? body.AccountNumber)
          : "";
      const externalReference =
        typeof (body.transactionId ?? body.transactionReference) === "string"
          ? String(body.transactionId ?? body.transactionReference)
          : null;
      if (!Number.isFinite(amount) || amount <= 0) {
        res.json({ received: true });
        return;
      }
      await ingestIncomingPayment(ctx, {
        source: "bank_ipn",
        method: "bank_transfer",
        amount,
        accountReference: reference,
        externalReference,
        channelId: channel._id,
        payerName:
          typeof (body.payerName ?? body.narrative) === "string"
            ? String(body.payerName ?? body.narrative)
            : null,
        receivedAt: body.receivedAt
          ? new Date(String(body.receivedAt))
          : undefined,
        actorId: null,
        actorRole: "system_webhook",
        meta: webhookMeta(req),
      });
      res.json({ received: true });
    } catch (err) {
      logger.error({ err, channelId: channel._id }, "bank IPN failed");
      res.json({ received: true });
    }
  }
);
