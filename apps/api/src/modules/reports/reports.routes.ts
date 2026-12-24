import { Router, type Request, type Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
  requireAnyPermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectId } from "@fluxlearn/validation/common";
import {
  FeeInvoice,
  FeePayment,
  AttendanceRecord,
  SalaryRecord,
  Student,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { toCsv } from "../../services/csv.service.js";
import { reportsOverview, reportsOverviewQuery } from "./overview.js";

export const reportsRouter: Router = Router();
reportsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

reportsRouter.get(
  "/overview",
  requireAnyPermission(
    "attendance:read:all",
    "fee:read:tenant",
    "grade:read:all"
  ),
  validate({ query: reportsOverviewQuery }),
  reportsOverview
);

function sendCsv(res: Response, filename: string, body: string) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.end(body);
}

const feesExportQuery = z.object({
  academicYearId: objectId.optional(),
  status: z
    .enum(["pending", "partial", "paid", "waived", "cancelled"])
    .optional(),
});

reportsRouter.get(
  "/fees/export.csv",
  // Exporting is a read of the data: report:export alone must not open fees.
  requirePermission("report:export", "fee:read:tenant"),
  validate({ query: feesExportQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { academicYearId, status } = req.query as unknown as {
        academicYearId?: string;
        status?: string;
      };
      const filter: Record<string, unknown> = {};
      if (academicYearId)
        filter.academicYearId = new Types.ObjectId(academicYearId);
      if (status) filter.status = status;

      const invoices = await withTenant(FeeInvoice, ctx)
        .find(filter)
        .sort({ dueDate: 1 })
        .limit(10_000);
      const studentIds = Array.from(
        new Set(invoices.map((i) => i.studentId.toString()))
      ).map((s) => new Types.ObjectId(s));
      const students = await withTenant(Student, ctx).find({
        _id: { $in: studentIds },
      });
      const byStudent = new Map(students.map((s) => [s._id.toString(), s]));

      const rows = invoices.map((inv) => {
        const s = byStudent.get(inv.studentId.toString());
        return {
          invoiceNumber: inv.invoiceNumber,
          admissionNumber: s?.admissionNumber ?? "",
          studentName: s ? `${s.firstName} ${s.lastName}` : "",
          periodKey: inv.periodKey,
          totalAmount: inv.totalAmount.toFixed(2),
          amountPaid: inv.amountPaid.toFixed(2),
          amountWaived: inv.amountWaived.toFixed(2),
          remaining: (
            inv.totalAmount -
            inv.amountPaid -
            inv.amountWaived
          ).toFixed(2),
          status: inv.status,
          dueDate: inv.dueDate.toISOString().slice(0, 10),
        };
      });

      const csv = toCsv(rows, [
        { key: "invoiceNumber", header: "Invoice" },
        { key: "admissionNumber", header: "Admission" },
        { key: "studentName", header: "Student" },
        { key: "periodKey", header: "Period" },
        { key: "totalAmount", header: "Total" },
        { key: "amountPaid", header: "Paid" },
        { key: "amountWaived", header: "Waived" },
        { key: "remaining", header: "Remaining" },
        { key: "status", header: "Status" },
        { key: "dueDate", header: "Due" },
      ]);

      await auditLogger.logRead(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "report.fees.export",
          resource: "fee_invoice",
          resourceId: null,
          fields: ["csv"],
        },
        meta(req)
      );

      sendCsv(res, `fees-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    } catch (err) {
      next(err);
    }
  }
);

const attendanceExportQuery = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
  sectionId: objectId.optional(),
});

reportsRouter.get(
  "/attendance/export.csv",
  requirePermission("report:export", "attendance:read:all"),
  validate({ query: attendanceExportQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { from, to, sectionId } = req.query as unknown as {
        from: Date;
        to: Date;
        sectionId?: string;
      };
      const filter: Record<string, unknown> = {
        date: { $gte: from, $lte: to },
      };
      if (sectionId) filter.sectionId = new Types.ObjectId(sectionId);
      const records = await withTenant(AttendanceRecord, ctx)
        .find(filter)
        .sort({ date: -1 })
        .limit(50_000);

      const studentIds = Array.from(
        new Set(records.map((r) => r.studentId.toString()))
      ).map((s) => new Types.ObjectId(s));
      const students = await withTenant(Student, ctx).find({
        _id: { $in: studentIds },
      });
      const byStudent = new Map(students.map((s) => [s._id.toString(), s]));

      const rows = records.map((r) => {
        const s = byStudent.get(r.studentId.toString());
        return {
          date: r.date.toISOString().slice(0, 10),
          admissionNumber: s?.admissionNumber ?? "",
          studentName: s ? `${s.firstName} ${s.lastName}` : "",
          status: r.status,
          note: r.note,
        };
      });

      const csv = toCsv(rows, [
        { key: "date", header: "Date" },
        { key: "admissionNumber", header: "Admission" },
        { key: "studentName", header: "Student" },
        { key: "status", header: "Status" },
        { key: "note", header: "Note" },
      ]);

      await auditLogger.logRead(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "report.attendance.export",
          resource: "attendance_record",
          resourceId: null,
          fields: ["csv"],
        },
        meta(req)
      );

      sendCsv(
        res,
        `attendance-${new Date().toISOString().slice(0, 10)}.csv`,
        csv
      );
    } catch (err) {
      next(err);
    }
  }
);

const payrollExportQuery = z.object({
  year: z.coerce.number().int(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

reportsRouter.get(
  "/payroll/export.csv",
  requirePermission("report:export", "salary:read:all"),
  validate({ query: payrollExportQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { year, month } = req.query as unknown as {
        year: number;
        month?: number;
      };
      const filter: Record<string, unknown> = { year };
      if (month) filter.month = month;
      const records = await withTenant(SalaryRecord, ctx)
        .find(filter)
        .sort({ year: -1, month: -1 })
        .limit(10_000);

      const rows = records.map((r) => ({
        payslip: r.payslipNumber,
        year: r.year,
        month: r.month,
        baseAmount: r.baseAmount.toFixed(2),
        earnings: r.earnings.toFixed(2),
        deductions: r.deductions.toFixed(2),
        netAmount: r.netAmount.toFixed(2),
        status: r.status,
        paidAt: r.paidAt ? r.paidAt.toISOString().slice(0, 10) : "",
      }));

      const csv = toCsv(rows, [
        { key: "payslip", header: "Payslip" },
        { key: "year", header: "Year" },
        { key: "month", header: "Month" },
        { key: "baseAmount", header: "Base" },
        { key: "earnings", header: "Earnings" },
        { key: "deductions", header: "Deductions" },
        { key: "netAmount", header: "Net" },
        { key: "status", header: "Status" },
        { key: "paidAt", header: "Paid at" },
      ]);

      await auditLogger.logRead(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "report.payroll.export",
          resource: "salary_record",
          resourceId: null,
          fields: ["csv"],
        },
        meta(req)
      );

      sendCsv(
        res,
        `payroll-${year}${month ? `-${String(month).padStart(2, "0")}` : ""}.csv`,
        csv
      );
    } catch (err) {
      next(err);
    }
  }
);

// Use of FeePayment is kept for parity even if not yet exported; the audit
// logger and downstream Phase 6+ reports will read from it.
void FeePayment;
