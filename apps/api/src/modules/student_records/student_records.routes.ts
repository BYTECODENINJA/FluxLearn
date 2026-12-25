// One student's record, read by everyone who may see it:
// school staff with `:all` / `:tenant` permissions, teachers for students in
// their own sections, the student themself, and linked parents. Each area is
// authorized separately by studentAccess(); a caller who can see nothing gets
// a 404 so a student id from another family can't be probed.
//
//   GET  /student-records/:id                              profile + placement + access
//   GET  /student-records/:id/attendance                   records + summary (date range)
//   GET  /student-records/:id/grades                       marks grouped by exam
//   GET  /student-records/:id/remarks                      remarks the caller may read
//   GET  /student-records/:id/fees                         invoices + payments
//   GET  /student-records/:id/payments/:paymentId/receipt.pdf
//   GET  /student-records/:id/report-card.pdf?examId=

import { Router, type Request, type Response } from "express";
import * as React from "react";
import {
  AcademicYear,
  Exam,
  FeeInvoice,
  FeePayment,
  HostelAllocation,
  HostelRoom,
  LibraryBook,
  LibraryLoan,
  Parent,
  Remark,
  School,
  Student,
  TransportAssignment,
  TransportRoute,
  User,
} from "@fluxlearn/db";
import {
  dateRangeQuery,
  reportCardQuery,
  studentPaymentParams,
  studentRecordParams,
} from "@fluxlearn/validation/me";
import { requireAuth } from "../../middleware/auth.js";
import { requireTenant } from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { renderFeeReceipt } from "../../services/pdf/documents.js";
import { renderPdfToBuffer } from "../../services/pdf/render.js";
import {
  ReportCardPdf,
  type ReportCardData,
} from "../../services/pdf/report_card.js";
import {
  studentAccess,
  type StudentAccess,
} from "../../services/scopes/student_access.js";
import { dayRange, yearToDateRange } from "../../utils/dates.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId, tenantId } from "../../utils/params.js";
import { currentEnrollments } from "../academics/_enrich.js";
import { attendanceSummaryFor, gradesFor } from "./_queries.js";

export const studentRecordsRouter: Router = Router();
studentRecordsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

type Area = "profile" | "attendance" | "grades" | "remarks" | "fees" | "pay";

function allows(access: StudentAccess, area: Area): boolean {
  if (area === "remarks") return access.remarks.length > 0;
  return access[area];
}

// Loads the student (tenant-scoped) and checks one area. Unknown student and
// "no access at all" both read as 404; known-but-not-this-area is 403.
async function load(req: Request, area: Area) {
  const ctx = req.ctx!;
  const id = paramId(req);
  const student = await withTenant(Student, ctx).findById(id.toString());
  if (!student) throw new AppError("NOT_FOUND", "Student not found.", 404);
  const access = await studentAccess(ctx, student._id);
  if (!access.profile && !access.attendance && !access.grades && !access.fees) {
    throw new AppError("NOT_FOUND", "Student not found.", 404);
  }
  if (!allows(access, area)) {
    throw new AppError(
      "FORBIDDEN",
      "You can't view this part of the record.",
      403
    );
  }
  return { ctx, student, access };
}

studentRecordsRouter.get(
  "/:id",
  validate({ params: studentRecordParams }),
  async (req, res, next) => {
    try {
      const { ctx, student, access } = await load(req, "profile");
      const [placement, parents] = await Promise.all([
        currentEnrollments(ctx, [student._id]).then(
          (m) => m.get(student._id.toString()) ?? null
        ),
        withTenant(Parent, ctx)
          .find({ _id: { $in: student.parentIds } })
          .select("firstName lastName relation"),
      ]);
      res.json(
        ok({
          student: {
            _id: student._id.toString(),
            admissionNumber: student.admissionNumber,
            firstName: student.firstName,
            lastName: student.lastName,
            gender: student.gender,
          },
          placement,
          parents: parents.map((p) => ({
            _id: p._id.toString(),
            name: `${p.firstName} ${p.lastName}`,
            relation: p.relation,
          })),
          access,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

studentRecordsRouter.get(
  "/:id/services",
  validate({ params: studentRecordParams }),
  async (req, res, next) => {
    try {
      const { ctx, student } = await load(req, "profile");
      const [transportAssignment, hostelAllocation, loanRows] =
        await Promise.all([
          withTenant(TransportAssignment, ctx).findOne({
            studentId: student._id,
          }),
          withTenant(HostelAllocation, ctx).findOne({
            studentId: student._id,
            vacatedAt: null,
          }),
          withTenant(LibraryLoan, ctx)
            .find({ studentId: student._id, returnedAt: null })
            .sort({ dueAt: 1 })
            .limit(50),
        ]);

      const [route, room, books] = await Promise.all([
        transportAssignment
          ? withTenant(TransportRoute, ctx).findById(
              transportAssignment.routeId.toString()
            )
          : null,
        hostelAllocation
          ? withTenant(HostelRoom, ctx).findById(
              hostelAllocation.roomId.toString()
            )
          : null,
        loanRows.length > 0
          ? withTenant(LibraryBook, ctx)
              .find({ _id: { $in: loanRows.map((l) => l.bookId) } })
              .select("title")
          : [],
      ]);
      const bookTitle = new Map(books.map((b) => [b._id.toString(), b.title]));
      const now = new Date();
      const stop = route?.stops.find(
        (s) => s.name === transportAssignment!.stopName
      );
      res.json(
        ok({
          transport:
            route && transportAssignment
              ? {
                  route: route.name,
                  vehicleNumber: route.vehicleNumber,
                  driverName: route.driverName,
                  driverPhone: route.driverPhone,
                  stop: transportAssignment.stopName || null,
                  pickupTime: stop?.time || null,
                }
              : null,
          hostel:
            room && hostelAllocation
              ? {
                  building: room.building,
                  roomNumber: room.roomNumber,
                  floor: room.floor,
                  since: hostelAllocation.allocatedAt.toISOString(),
                }
              : null,
          loans: loanRows.map((l) => ({
            _id: l._id.toString(),
            bookId: l.bookId.toString(),
            title: bookTitle.get(l.bookId.toString()) ?? "Removed book",
            dueAt: l.dueAt.toISOString(),
            overdue: l.dueAt < now,
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

studentRecordsRouter.get(
  "/:id/attendance",
  validate({ params: studentRecordParams, query: dateRangeQuery }),
  async (req, res, next) => {
    try {
      const { ctx, student } = await load(req, "attendance");
      const q = req.query as unknown as { from?: Date; to?: Date };
      const range = dayRange(q.from, q.to);
      const data = await attendanceSummaryFor(
        ctx,
        student._id,
        range.from,
        range.to
      );
      res.json(
        ok({
          ...data,
          range: { from: range.from.toISOString(), to: range.to.toISOString() },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

studentRecordsRouter.get(
  "/:id/grades",
  validate({ params: studentRecordParams }),
  async (req, res, next) => {
    try {
      const { ctx, student } = await load(req, "grades");
      res.json(ok(await gradesFor(ctx, student._id)));
    } catch (err) {
      next(err);
    }
  }
);

studentRecordsRouter.get(
  "/:id/remarks",
  validate({ params: studentRecordParams }),
  async (req, res, next) => {
    try {
      const { ctx, student, access } = await load(req, "remarks");
      const remarks = await withTenant(Remark, ctx)
        .find({ studentId: student._id, visibility: { $in: access.remarks } })
        .sort({ createdAt: -1 })
        .limit(200);
      const authors = await User.find({
        _id: { $in: [...new Set(remarks.map((r) => r.authorId.toString()))] },
      }).select("firstName lastName");
      const authorName = new Map(
        authors.map((a) => [a._id.toString(), `${a.firstName} ${a.lastName}`])
      );
      res.json(
        ok(
          remarks.map((r) => ({
            _id: r._id.toString(),
            type: r.type,
            visibility: r.visibility,
            body: r.body,
            createdAt: r.createdAt.toISOString(),
            author: authorName.get(r.authorId.toString()) ?? "Staff",
            authorId: r.authorId.toString(),
          }))
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

studentRecordsRouter.get(
  "/:id/fees",
  validate({ params: studentRecordParams }),
  async (req, res, next) => {
    try {
      const { ctx, student, access } = await load(req, "fees");
      const [invoices, payments, school] = await Promise.all([
        withTenant(FeeInvoice, ctx)
          .find({ studentId: student._id, status: { $ne: "cancelled" } })
          .sort({ dueDate: -1 })
          .limit(200),
        withTenant(FeePayment, ctx)
          .find({ studentId: student._id })
          .sort({ receivedAt: -1 })
          .limit(200),
        School.findById(tenantId(ctx)).select("currency locale"),
      ]);
      const due = invoices
        .filter((i) => i.status === "pending" || i.status === "partial")
        .reduce(
          (s, i) => s + (i.totalAmount - i.amountPaid - i.amountWaived),
          0
        );
      res.json(
        ok({
          invoices: invoices.map((i) => ({
            ...i.toJSON(),
            remaining: i.totalAmount - i.amountPaid - i.amountWaived,
          })),
          payments: payments.map((p) => p.toJSON()),
          totals: { due },
          currency: school?.currency ?? "USD",
          locale: school?.locale ?? "en-US",
          canPay: access.pay,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

studentRecordsRouter.get(
  "/:id/payments/:paymentId/receipt.pdf",
  validate({ params: studentPaymentParams }),
  async (req, res: Response, next) => {
    try {
      const { ctx, student } = await load(req, "fees");
      const payment = await withTenant(FeePayment, ctx).findOne({
        _id: paramId(req, "paymentId"),
        studentId: student._id,
      });
      if (!payment) throw new AppError("NOT_FOUND", "Payment not found.", 404);
      const pdf = await renderFeeReceipt(ctx, payment);
      await auditLogger.logRead(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee.receipt.download",
          resource: "fee_payment",
          resourceId: payment._id,
          fields: ["receipt"],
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

studentRecordsRouter.get(
  "/:id/report-card.pdf",
  validate({ params: studentRecordParams, query: reportCardQuery }),
  async (req, res: Response, next) => {
    try {
      const { ctx, student, access } = await load(req, "grades");
      const { examId } = req.query as unknown as { examId: string };
      const exam = await withTenant(Exam, ctx).findById(examId);
      if (!exam) throw new AppError("NOT_FOUND", "Exam not found.", 404);
      const [all, placement, school, year, remarks] = await Promise.all([
        gradesFor(ctx, student._id),
        currentEnrollments(ctx, [student._id]).then(
          (m) => m.get(student._id.toString()) ?? null
        ),
        School.findById(tenantId(ctx)),
        withTenant(AcademicYear, ctx).findById(exam.academicYearId.toString()),
        access.remarks.length > 0
          ? withTenant(Remark, ctx)
              .find({
                studentId: student._id,
                examId: exam._id,
                // Report cards go home: never print staff-only remarks.
                visibility: {
                  $in: access.remarks.filter((v) => v !== "private"),
                },
              })
              .sort({ createdAt: 1 })
          : Promise.resolve([]),
      ]);
      if (!school) throw new AppError("NOT_FOUND", "School not found.", 404);
      const examGrades = all.find((g) => g.exam._id === exam._id.toString());
      // Year to date: approved leave can write "excused" days ahead, and a
      // day that hasn't happened yet isn't attendance (same as the tab).
      const range = year ? yearToDateRange(year.startDate, year.endDate) : null;
      const attendance =
        access.attendance && range
          ? (await attendanceSummaryFor(ctx, student._id, range.from, range.to))
              .summary
          : null;

      const data: ReportCardData = {
        documentNumber: `RC-${exam._id.toString().slice(-6).toUpperCase()}-${student.admissionNumber}`,
        generatedAt: new Date(),
        school: { name: school.name, address: school.address },
        student: {
          firstName: student.firstName,
          lastName: student.lastName,
          admissionNumber: student.admissionNumber,
        },
        placement: {
          className: placement?.className ?? null,
          sectionName: placement?.sectionName ?? null,
          rollNumber: placement?.rollNumber ?? null,
        },
        exam: {
          name: exam.name,
          startDate: exam.startDate,
          endDate: exam.endDate,
        },
        rows: (examGrades?.subjects ?? []).map((s) => ({
          subject: s.subject,
          marksObtained: s.marksObtained,
          maxMarks: s.maxMarks,
          percentage: s.percentage,
          letter: s.letter,
        })),
        totals: examGrades?.totals ?? {
          marksObtained: 0,
          maxMarks: 0,
          percentage: 0,
          letter: "-",
        },
        attendance: attendance
          ? {
              present: attendance.present + attendance.late,
              total: attendance.total,
              rate: attendance.rate,
            }
          : null,
        remarks: remarks.map((r) => ({ type: r.type, body: r.body })),
        locale: { locale: school.locale, currency: school.currency },
      };
      const buffer = await renderPdfToBuffer(
        React.createElement(ReportCardPdf, { data })
      );
      await auditLogger.logRead(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "grade.report_card.download",
          resource: "student",
          resourceId: student._id,
          fields: ["report_card"],
        },
        meta(req)
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${data.documentNumber}.pdf"`
      );
      res.end(buffer);
    } catch (err) {
      next(err);
    }
  }
);
