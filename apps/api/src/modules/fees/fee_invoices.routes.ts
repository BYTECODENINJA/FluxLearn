import { Router, type Request } from "express";
import { Types } from "mongoose";
import { paramId, tenantId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireAnyPermission,
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  generateInvoicesSchema,
  listFeeInvoicesQuery,
  waiveInvoiceSchema,
} from "@fluxlearn/validation/finance";
import {
  FeeInvoice,
  FeePaymentChannel,
  FeeStructure,
  Student,
  Enrollment,
} from "@fluxlearn/db";
import { publicChannel } from "../../services/payments/channels.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import { invoiceNumber, paymentRef } from "./_number.js";

export const feeInvoicesRouter: Router = Router();
feeInvoicesRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

// Public payment details for one invoice: the school's own M-Pesa PayBill /
// Till / bank account plus the short reference that auto-matches incoming
// money to this invoice. No credentials or secrets leave the server.
feeInvoicesRouter.get(
  "/:id/payment-instructions",
  requireAnyPermission("fee:collect", "fee:read:tenant", "fee:read:own"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const invoice = await withTenant(FeeInvoice, ctx).findById(
        paramId(req).toString()
      );
      if (!invoice) throw new AppError("NOT_FOUND", "Invoice not found.", 404);
      const channels = (
        await withTenant(FeePaymentChannel, ctx).find({ isActive: true })
      ).map(publicChannel);
      const balance = Math.max(
        0,
        invoice.totalAmount - invoice.amountPaid - invoice.amountWaived
      );
      res.json(
        ok({
          invoiceId: invoice._id.toString(),
          invoiceNumber: invoice.invoiceNumber,
          paymentRef: invoice.paymentRef,
          amountDue: balance,
          currency: channels[0]?.currency ?? "KES",
          payable:
            balance > 0 &&
            invoice.status !== "paid" &&
            invoice.status !== "waived" &&
            invoice.status !== "cancelled",
          channels,
          stkPushAvailable: channels.some((c) => c.stkPushEnabled),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

feeInvoicesRouter.get(
  "/",
  requirePermission("fee:read:tenant"),
  validate({ query: listFeeInvoicesQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, studentId, academicYearId, status } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          studentId?: string;
          academicYearId?: string;
          status?: string;
        };
      const filter: Record<string, unknown> = {};
      if (studentId) filter.studentId = new Types.ObjectId(studentId);
      if (academicYearId)
        filter.academicYearId = new Types.ObjectId(academicYearId);
      if (status) filter.status = status;
      const skip = (page - 1) * pageSize;
      const repo = withTenant(FeeInvoice, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ dueDate: 1 }).skip(skip).limit(pageSize),
        repo.countDocuments(filter),
      ]);
      // Who each invoice is for (name + admission number only, no PII), so
      // the invoices table and payment picker can show the student.
      const studentIds = [
        ...new Set(items.map((d) => d.studentId.toString())),
      ].map((id) => new Types.ObjectId(id));
      const students =
        studentIds.length > 0
          ? await withTenant(Student, ctx)
              .find({ _id: { $in: studentIds } })
              .select("firstName lastName admissionNumber")
          : [];
      const studentById = new Map(
        students.map((s) => [
          s._id.toString(),
          {
            name: `${s.firstName} ${s.lastName}`.trim(),
            admissionNumber: s.admissionNumber,
          },
        ])
      );
      res.json(
        ok(
          items.map((d) => ({
            ...d.toJSON(),
            student: studentById.get(d.studentId.toString()) ?? null,
          })),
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

// POST /fee-invoices/generate - idempotent per (student, structure, periodKey).
feeInvoicesRouter.post(
  "/generate",
  requirePermission("fee_structure:create"),
  validate({ body: generateInvoicesSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        feeStructureId: string;
        periodKey: string;
        dueDate: Date;
        studentIds?: string[];
        sectionId?: string;
      };

      const structure = await withTenant(FeeStructure, ctx).findById(
        body.feeStructureId
      );
      if (!structure)
        throw new AppError("NOT_FOUND", "Fee structure not found.", 404);

      let studentIds: Types.ObjectId[];
      if (body.studentIds && body.studentIds.length > 0) {
        const ids = body.studentIds.map((s) => new Types.ObjectId(s));
        const found = await withTenant(Student, ctx).find({
          _id: { $in: ids },
        });
        studentIds = found.map((s) => s._id);
      } else if (body.sectionId) {
        const enrollments = await withTenant(Enrollment, ctx).find({
          sectionId: new Types.ObjectId(body.sectionId),
          academicYearId: structure.academicYearId,
          status: "active",
        });
        studentIds = enrollments.map((e) => e.studentId);
      } else {
        throw new AppError(
          "VALIDATION_ERROR",
          "Provide studentIds or sectionId.",
          400
        );
      }

      if (studentIds.length === 0) {
        res.json(ok({ created: 0, skipped: 0, total: 0 }));
        return;
      }

      const lines = structure.items.map((it) => ({
        name: it.name,
        amount: it.amount,
      }));
      const totalAmount = lines.reduce((s, l) => s + l.amount, 0);

      const schoolId = tenantId(ctx);
      let created = 0;
      let skipped = 0;
      for (const sId of studentIds) {
        // Race-safe: rely on the partial-unique index to dedupe.
        try {
          await FeeInvoice.create({
            schoolId,
            studentId: sId,
            academicYearId: structure.academicYearId,
            feeStructureId: structure._id,
            periodKey: body.periodKey,
            invoiceNumber: invoiceNumber(),
            paymentRef: paymentRef(),
            lines,
            totalAmount,
            amountPaid: 0,
            amountWaived: 0,
            dueDate: body.dueDate,
            status: "pending",
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          });
          created++;
        } catch (err) {
          if ((err as { code?: number }).code === 11000) {
            skipped++;
          } else {
            throw err;
          }
        }
      }

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee_invoice.generate",
          resource: "fee_invoice",
          resourceId: null,
          after: {
            feeStructureId: structure._id.toString(),
            periodKey: body.periodKey,
            total: studentIds.length,
            created,
            skipped,
          },
        },
        meta(req)
      );

      res.json(ok({ created, skipped, total: studentIds.length }));
    } catch (err) {
      next(err);
    }
  }
);

feeInvoicesRouter.post(
  "/:id/waive",
  requirePermission("fee:waive"),
  validate({ params: objectIdParam, body: waiveInvoiceSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const { amount, reason } = req.body as { amount: number; reason: string };
      const invoice = await withTenant(FeeInvoice, ctx).findById(id.toString());
      if (!invoice) throw new AppError("NOT_FOUND", "Invoice not found.", 404);
      const before = invoice.toObject();
      const remaining =
        invoice.totalAmount - invoice.amountPaid - invoice.amountWaived;
      if (amount > remaining) {
        throw new AppError(
          "VALIDATION_ERROR",
          `Waiver exceeds remaining balance (${remaining}).`,
          400
        );
      }
      invoice.amountWaived += amount;
      invoice.notes = `${invoice.notes ? invoice.notes + "\n" : ""}Waived ${amount}: ${reason}`;
      const remainingAfter =
        invoice.totalAmount - invoice.amountPaid - invoice.amountWaived;
      if (remainingAfter === 0) {
        invoice.status = invoice.amountPaid === 0 ? "waived" : "paid";
      } else if (invoice.amountPaid > 0) {
        invoice.status = "partial";
      }
      invoice.updatedBy = ctx.userId;
      await invoice.save();
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee.waive",
          resource: "fee_invoice",
          resourceId: id,
          before,
          after: invoice.toObject(),
          metadata: { reason },
        },
        meta(req)
      );
      res.json(ok(invoice.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);
