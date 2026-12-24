import { Router, type Request, type Response } from "express";
import { Types, type QueryFilter } from "mongoose";
import { paramId, tenantId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  generatePayrollSchema,
  listSalaryRecordsQuery,
  paySalarySchema,
} from "@fluxlearn/validation/payroll";
import {
  SalaryRecord,
  SalaryStructure,
  Teacher,
  Staff,
  School,
  type StaffDoc,
  type TeacherDoc,
} from "@fluxlearn/db";
import type { TenantContext } from "../../types/context.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import { payslipNumber } from "../fees/_number.js";
import { renderPayslip } from "../../services/pdf/documents.js";

export const salaryRecordsRouter: Router = Router();
salaryRecordsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

// Whose payslip each row is: name + employee ID only (no PII), from this
// school's teachers and staff. Removed employees still name their old payslips.
async function employeeNames(
  ctx: TenantContext,
  records: readonly {
    teacherId: Types.ObjectId | null;
    staffId: Types.ObjectId | null;
  }[]
): Promise<Map<string, { name: string; employeeId: string }>> {
  const teacherIds = records.flatMap((r) => (r.teacherId ? [r.teacherId] : []));
  const staffIds = records.flatMap((r) => (r.staffId ? [r.staffId] : []));
  const select = "firstName lastName employeeId";
  const [teachers, staff] = await Promise.all([
    teacherIds.length > 0
      ? withTenant(Teacher, ctx)
          .find({
            _id: { $in: teacherIds },
            _includeDeleted: true,
          } as QueryFilter<TeacherDoc>)
          .select(select)
      : Promise.resolve([]),
    staffIds.length > 0
      ? withTenant(Staff, ctx)
          .find({
            _id: { $in: staffIds },
            _includeDeleted: true,
          } as QueryFilter<StaffDoc>)
          .select(select)
      : Promise.resolve([]),
  ]);
  const byId = new Map<string, { name: string; employeeId: string }>();
  for (const p of [...teachers, ...staff]) {
    byId.set(p._id.toString(), {
      name: `${p.firstName} ${p.lastName}`.trim(),
      employeeId: p.employeeId,
    });
  }
  return byId;
}

salaryRecordsRouter.get(
  "/",
  requirePermission("salary:read:all"),
  validate({ query: listSalaryRecordsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, year, month, status, teacherId, staffId } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          year?: number;
          month?: number;
          status?: string;
          teacherId?: string;
          staffId?: string;
        };
      const filter: Record<string, unknown> = {};
      if (year) filter.year = year;
      if (month) filter.month = month;
      if (status) filter.status = status;
      if (teacherId) filter.teacherId = new Types.ObjectId(teacherId);
      if (staffId) filter.staffId = new Types.ObjectId(staffId);
      const skip = (page - 1) * pageSize;
      const repo = withTenant(SalaryRecord, ctx);
      const [items, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ year: -1, month: -1 })
          .skip(skip)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      const employees = await employeeNames(ctx, items);
      res.json(
        ok(
          items.map((d) => ({
            ...d.toJSON(),
            employee:
              employees.get((d.teacherId ?? d.staffId)?.toString() ?? "") ??
              null,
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

// POST /salary-records/generate - idempotent per (person, year, month).
salaryRecordsRouter.post(
  "/generate",
  requirePermission("salary_structure:create"),
  validate({ body: generatePayrollSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        year: number;
        month: number;
        structureId: string;
        teacherIds?: string[];
        staffIds?: string[];
      };
      const structure = await withTenant(SalaryStructure, ctx).findById(
        body.structureId
      );
      if (!structure)
        throw new AppError("NOT_FOUND", "Salary structure not found.", 404);

      const earnings = structure.components
        .filter((c) => c.kind === "earning")
        .reduce((s, c) => s + c.amount, 0);
      const deductions = structure.components
        .filter((c) => c.kind === "deduction")
        .reduce((s, c) => s + c.amount, 0);
      const netAmount = structure.baseAmount + earnings - deductions;
      const components = structure.components.map((c) => ({
        name: c.name,
        amount: c.amount,
        kind: c.kind,
      }));

      const teacherIds = (body.teacherIds ?? []).map(
        (x) => new Types.ObjectId(x)
      );
      const staffIds = (body.staffIds ?? []).map((x) => new Types.ObjectId(x));

      // Confirm tenant ownership.
      if (teacherIds.length > 0) {
        const found = await withTenant(Teacher, ctx).find({
          _id: { $in: teacherIds },
        });
        if (found.length !== teacherIds.length) {
          throw new AppError(
            "NOT_FOUND",
            "One or more teachers not found in this school.",
            404
          );
        }
      }
      if (staffIds.length > 0) {
        const found = await withTenant(Staff, ctx).find({
          _id: { $in: staffIds },
        });
        if (found.length !== staffIds.length) {
          throw new AppError(
            "NOT_FOUND",
            "One or more staff not found in this school.",
            404
          );
        }
      }

      const schoolId = tenantId(ctx);
      let created = 0;
      let skipped = 0;
      const upsert = async (
        personField: "teacherId" | "staffId",
        id: Types.ObjectId
      ) => {
        try {
          await SalaryRecord.create({
            schoolId,
            [personField]: id,
            structureId: structure._id,
            year: body.year,
            month: body.month,
            baseAmount: structure.baseAmount,
            earnings,
            deductions,
            netAmount,
            components,
            payslipNumber: payslipNumber(),
            status: "pending",
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          });
          created++;
        } catch (err) {
          if ((err as { code?: number }).code === 11000) skipped++;
          else throw err;
        }
      };

      for (const t of teacherIds) await upsert("teacherId", t);
      for (const s of staffIds) await upsert("staffId", s);
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "payroll.generate",
          resource: "salary_record",
          resourceId: null,
          after: {
            year: body.year,
            month: body.month,
            created,
            skipped,
            total: teacherIds.length + staffIds.length,
          },
        },
        meta(req)
      );

      res.json(
        ok({ created, skipped, total: teacherIds.length + staffIds.length })
      );
    } catch (err) {
      next(err);
    }
  }
);

salaryRecordsRouter.post(
  "/:id/pay",
  requirePermission("salary:pay"),
  validate({ params: objectIdParam, body: paySalarySchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const record = await withTenant(SalaryRecord, ctx).findById(
        id.toString()
      );
      if (!record)
        throw new AppError("NOT_FOUND", "Salary record not found.", 404);
      if (record.status === "paid") {
        throw new AppError("CONFLICT", "Already paid.", 409);
      }
      if (record.status === "cancelled") {
        throw new AppError(
          "CONFLICT",
          "This payslip was cancelled and can't be paid.",
          409
        );
      }
      const body = req.body as {
        paidAt?: Date;
        method: "cash" | "bank_transfer" | "online" | "cheque" | "other";
        reference: string;
        notes: string;
      };
      const before = record.toObject();
      record.status = "paid";
      record.paidAt = body.paidAt ?? new Date();
      record.paymentMethod = body.method;
      record.paymentReference = body.reference;
      if (body.notes) record.notes = body.notes;
      record.updatedBy = ctx.userId;
      await record.save();
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "salary.pay",
          resource: "salary_record",
          resourceId: id,
          before,
          after: record.toObject(),
        },
        meta(req)
      );
      res.json(ok(record.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

salaryRecordsRouter.get(
  "/:id/payslip.pdf",
  requirePermission("salary:read:all"),
  validate({ params: objectIdParam }),
  async (req, res: Response, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const record = await withTenant(SalaryRecord, ctx).findById(
        id.toString()
      );
      if (!record) throw new AppError("NOT_FOUND", "Payslip not found.", 404);

      const pdf = await renderPayslip(ctx, record);
      await auditLogger.logRead(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "payroll.payslip.download",
          resource: "salary_record",
          resourceId: record._id,
          fields: ["payslip"],
        },
        meta(req)
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${pdf.filename}"`
      );
      res.end(pdf.buffer);
    } catch (err) {
      next(err);
    }
  }
);
