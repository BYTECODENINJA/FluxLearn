import { Router, type Request } from "express";
import type { Types } from "mongoose";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createPaymentChannelSchema,
  stkPushSchema,
  updatePaymentChannelSchema,
} from "@fluxlearn/validation/finance";
import {
  FeeInvoice,
  FeePaymentChannel,
  MpesaCheckoutRequest,
  encryptField,
  type ChannelCredentials,
} from "@fluxlearn/db";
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
  channelCallbackToken,
  channelCredentials,
  generateCallbackToken,
  hashCallbackToken,
  publicChannel,
} from "../../services/payments/channels.js";
import {
  initiateStkPush,
  registerC2bUrls,
} from "../../services/payments/mpesa.js";
import { ok, AppError } from "../../utils/envelope.js";

export const feePaymentChannelsRouter: Router = Router();
feePaymentChannelsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

function callbackUrl(
  req: Request,
  channelId: Types.ObjectId,
  kind: string,
  token: string
): string {
  const base =
    process.env.PAYMENT_WEBHOOK_BASE_URL ||
    process.env.APP_URL ||
    "http://localhost:8000";
  const provider = kind.startsWith("mpesa") ? "mpesa" : "bank";
  return `${base.replace(/\/+$/u, "")}/api/v1/payment-webhooks/${provider}/${channelId.toString()}/${token}`;
}

feePaymentChannelsRouter.get(
  "/",
  requirePermission("fee:read:tenant"),
  async (req, res, next) => {
    try {
      const items = await withTenant(FeePaymentChannel, req.ctx!).find({});
      res.json(ok(items.map(publicChannel)));
    } catch (err) {
      next(err);
    }
  }
);

feePaymentChannelsRouter.post(
  "/",
  requirePermission("fee:collect"),
  validate({ body: createPaymentChannelSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        kind: "mpesa_paybill" | "mpesa_till" | "bank_account";
        label: string;
        isActive: boolean;
        currency: string;
        paybillNumber?: string;
        tillNumber?: string;
        bankName?: string;
        accountNumber?: string;
        branch?: string;
        swiftCode?: string;
        instructions: string;
        stkPushEnabled: boolean;
        credentials?: ChannelCredentials;
      };
      const token = generateCallbackToken();
      const doc = await withTenant(FeePaymentChannel, ctx).create({
        ...body,
        credentials: body.credentials
          ? encryptField(JSON.stringify(body.credentials))
          : undefined,
        mpesaShortcode: body.paybillNumber ?? null,
        callbackToken: encryptField(token),
        callbackTokenHash: hashCallbackToken(token),
      });
      await auditLogger.log(
        {
          schoolId: tenantId(ctx),
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee_channel.create",
          resource: "fee_payment_channel",
          resourceId: doc._id,
          after: publicChannel(doc),
        },
        meta(req)
      );
      // The callback token is shown exactly once; only its hash is stored.
      res.status(201).json(
        ok({
          channel: publicChannel(doc),
          callbackToken: token,
          callbackUrl: callbackUrl(req, doc._id, doc.kind, token),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

feePaymentChannelsRouter.patch(
  "/:id",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam, body: updatePaymentChannelSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await withTenant(FeePaymentChannel, ctx).findById(
        paramId(req).toString()
      );
      if (!doc)
        throw new AppError("NOT_FOUND", "Payment channel not found.", 404);
      const before = publicChannel(doc);
      const body = req.body as Record<string, unknown>;
      const { credentials, ...publicUpdates } = body;
      Object.assign(doc, publicUpdates);
      if (credentials && typeof credentials === "object") {
        doc.credentials = encryptField(
          JSON.stringify({
            ...channelCredentials(doc),
            ...(credentials as ChannelCredentials),
          })
        );
      }
      if (doc.paybillNumber && doc.kind === "mpesa_paybill") {
        doc.mpesaShortcode = doc.paybillNumber;
      }
      doc.updatedBy = ctx.userId;
      await doc.save();
      await auditLogger.log(
        {
          schoolId: tenantId(ctx),
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee_channel.update",
          resource: "fee_payment_channel",
          resourceId: doc._id,
          before,
          after: publicChannel(doc),
        },
        meta(req)
      );
      res.json(ok(publicChannel(doc)));
    } catch (err) {
      next(err);
    }
  }
);

feePaymentChannelsRouter.post(
  "/:id/rotate-callback-token",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await withTenant(FeePaymentChannel, ctx).findById(
        paramId(req).toString()
      );
      if (!doc)
        throw new AppError("NOT_FOUND", "Payment channel not found.", 404);
      const token = generateCallbackToken();
      doc.callbackToken = encryptField(token);
      doc.callbackTokenHash = hashCallbackToken(token);
      doc.updatedBy = ctx.userId;
      await doc.save();
      await auditLogger.log(
        {
          schoolId: tenantId(ctx),
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee_channel.rotate_token",
          resource: "fee_payment_channel",
          resourceId: doc._id,
          after: publicChannel(doc),
        },
        meta(req)
      );
      res.json(
        ok({
          callbackToken: token,
          callbackUrl: callbackUrl(req, doc._id, doc.kind, token),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

// One-time registration of C2B confirmation URLs against the school's own
// Daraja shortcode (sandbox and production must be registered separately).
feePaymentChannelsRouter.post(
  "/:id/register-c2b-urls",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await withTenant(FeePaymentChannel, ctx).findById(
        paramId(req).toString()
      );
      if (!doc)
        throw new AppError("NOT_FOUND", "Payment channel not found.", 404);
      if (!doc.kind.startsWith("mpesa") || !doc.mpesaShortcode) {
        throw new AppError("CONFLICT", "Channel has no M-Pesa shortcode.", 409);
      }
      const token = channelCallbackToken(doc);
      if (!token) {
        throw new AppError(
          "CONFLICT",
          "Rotate the callback token before registering C2B URLs.",
          409
        );
      }
      const env =
        process.env.NODE_ENV === "production" ? "production" : "sandbox";
      const result = await registerC2bUrls({
        creds: channelCredentials(doc),
        env,
        shortcode: doc.mpesaShortcode,
        confirmationUrl: callbackUrl(req, doc._id, doc.kind, token),
        validationUrl: callbackUrl(req, doc._id, doc.kind, token),
      });
      res.json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

// Initiate an STK Push prompt from the parent portal / bursar desk. The
// callback is only applied to the checkout request created here.
feePaymentChannelsRouter.post(
  "/:id/stk-push",
  requirePermission("fee:collect"),
  validate({ params: objectIdParam, body: stkPushSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await withTenant(FeePaymentChannel, ctx).findById(
        paramId(req).toString()
      );
      if (!doc || !doc.isActive || doc.kind !== "mpesa_paybill") {
        throw new AppError(
          "NOT_FOUND",
          "M-Pesa PayBill channel not found.",
          404
        );
      }
      if (
        !doc.stkPushEnabled ||
        !doc.mpesaShortcode ||
        !channelCredentials(doc).passkey
      ) {
        throw new AppError(
          "CONFLICT",
          "STK Push is not configured on this channel.",
          409
        );
      }
      const token = channelCallbackToken(doc);
      if (!token) {
        throw new AppError(
          "CONFLICT",
          "Channel callback token is missing.",
          409
        );
      }
      const { invoiceId, phone } = req.body as {
        invoiceId: string;
        phone: string;
      };
      const invoice = await withTenant(FeeInvoice, ctx).findById(invoiceId);
      if (
        !invoice ||
        (invoice.status !== "pending" && invoice.status !== "partial")
      ) {
        throw new AppError("CONFLICT", "Invoice is not payable.", 409);
      }
      const remaining =
        invoice.totalAmount - invoice.amountPaid - invoice.amountWaived;
      if (remaining <= 0)
        throw new AppError("CONFLICT", "Invoice has no balance.", 409);

      const env =
        process.env.NODE_ENV === "production" ? "production" : "sandbox";
      const response = await initiateStkPush({
        creds: channelCredentials(doc),
        env,
        shortcode: doc.mpesaShortcode,
        amount: remaining,
        phone,
        accountReference: invoice.paymentRef,
        callbackUrl: callbackUrl(req, doc._id, doc.kind, token),
        transactionDesc: invoice.invoiceNumber.slice(0, 13),
      });
      await withTenant(MpesaCheckoutRequest, ctx).create({
        channelId: doc._id,
        invoiceId: invoice._id,
        checkoutRequestId: response.CheckoutRequestID,
        merchantRequestId: response.MerchantRequestID,
        amount: remaining,
        phone: encryptField(phone),
      });
      await auditLogger.log(
        {
          schoolId: tenantId(ctx),
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee.stk_push",
          resource: "fee_invoice",
          resourceId: invoice._id,
          after: {
            channelId: doc._id.toString(),
            checkoutRequestId: response.CheckoutRequestID,
            amount: remaining,
          },
        },
        meta(req)
      );
      res.status(201).json(
        ok({
          checkoutRequestId: response.CheckoutRequestID,
          customerMessage: response.CustomerMessage,
          amount: remaining,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
