import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireTenant } from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import {
  AcademicYear,
  Enrollment,
  Subject,
  Student,
  Teacher,
  Staff,
  Parent,
  Class,
  Section,
  FeeInvoice,
  FeePayment,
  SalaryRecord,
  AttendanceRecord,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { ok } from "../../utils/envelope.js";

export const dashboardRouter: Router = Router();
dashboardRouter.use(requireAuth, requireTenant, generalRateLimit);

dashboardRouter.get("/summary", async (req, res, next) => {
  try {
    const ctx = req.ctx!;
    const now = new Date();
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    const has = (p: Parameters<typeof ctx.permissions.has>[0]) =>
      ctx.permissions.has(p);
    //: school-wide numbers are for staff who can already read them
    // elsewhere. Students, parents, teachers and staff get their own
    // dashboard from GET /me/summary; here every block they can't see is null.
    const canSchool = has("school:read:tenant");
    const canFees = has("fee:read:tenant");
    const canPayroll = has("salary:read:all");
    const canAttendance = has("attendance:read:all");
    const zero = Promise.resolve(0);

    const [
      studentCount,
      teacherCount,
      staffCount,
      parentCount,
      classCount,
      sectionCount,
      feesOutstanding,
      feesCollectedThisMonth,
      payrollPendingThisMonth,
      attendanceToday,
    ] = await Promise.all([
      canSchool ? withTenant(Student, ctx).countDocuments() : zero,
      canSchool ? withTenant(Teacher, ctx).countDocuments() : zero,
      canSchool ? withTenant(Staff, ctx).countDocuments() : zero,
      canSchool ? withTenant(Parent, ctx).countDocuments() : zero,
      canSchool ? withTenant(Class, ctx).countDocuments() : zero,
      canSchool ? withTenant(Section, ctx).countDocuments() : zero,
      // Outstanding = totalAmount - amountPaid - amountWaived on non-cancelled invoices.
      !canFees
        ? zero
        : FeeInvoice.aggregate([
            {
              $match: {
                schoolId: ctx.schoolId,
                deletedAt: null,
                status: { $in: ["pending", "partial"] },
              },
            },
            {
              $group: {
                _id: null,
                total: {
                  $sum: {
                    $subtract: [
                      "$totalAmount",
                      { $add: ["$amountPaid", "$amountWaived"] },
                    ],
                  },
                },
              },
            },
          ]).then((rows: Array<{ total: number }>) => rows[0]?.total ?? 0),
      !canFees
        ? zero
        : FeePayment.aggregate([
            {
              $match: {
                schoolId: ctx.schoolId,
                deletedAt: null,
                receivedAt: { $gte: startOfMonth },
              },
            },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ]).then((rows: Array<{ total: number }>) => rows[0]?.total ?? 0),
      !canPayroll
        ? Promise.resolve({ total: 0, count: 0 })
        : SalaryRecord.aggregate([
            {
              $match: {
                schoolId: ctx.schoolId,
                deletedAt: null,
                year: now.getUTCFullYear(),
                month: now.getUTCMonth() + 1,
                status: "pending",
              },
            },
            {
              $group: {
                _id: null,
                total: { $sum: "$netAmount" },
                count: { $sum: 1 },
              },
            },
          ]).then((rows: Array<{ total: number; count: number }>) => ({
            total: rows[0]?.total ?? 0,
            count: rows[0]?.count ?? 0,
          })),
      !canAttendance
        ? Promise.resolve(null)
        : withTenant(AttendanceRecord, ctx)
            .find({ date: todayStart })
            .select("status sectionId")
            .then((records) => {
              const buckets = { present: 0, absent: 0, late: 0, excused: 0 };
              const sections = new Set<string>();
              for (const r of records) {
                buckets[r.status]++;
                sections.add(r.sectionId.toString());
              }
              return { buckets, sectionsMarked: sections.size };
            }),
    ]);

    // Setup progress for the getting-started checklist on the dashboard.
    const [academicYearCount, currentYear, subjectCount, enrolledCount] =
      canSchool
        ? await Promise.all([
            withTenant(AcademicYear, ctx).countDocuments(),
            withTenant(AcademicYear, ctx)
              .findOne({ isCurrent: true })
              .select("name"),
            withTenant(Subject, ctx).countDocuments(),
            withTenant(Enrollment, ctx).countDocuments({ status: "active" }),
          ])
        : [0, null, 0, 0];

    // Recent fees collection trend - last 14 days.
    const sinceTrend = new Date(todayStart);
    sinceTrend.setUTCDate(sinceTrend.getUTCDate() - 13);
    const feesTrend = !canFees
      ? []
      : await FeePayment.aggregate<{ _id: string; total: number }>([
          {
            $match: {
              schoolId: ctx.schoolId,
              deletedAt: null,
              receivedAt: { $gte: sinceTrend },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$receivedAt",
                  timezone: "UTC",
                },
              },
              total: { $sum: "$amount" },
            },
          },
          { $sort: { _id: 1 } },
        ]);

    res.json(
      ok({
        counts: canSchool
          ? {
              students: studentCount,
              teachers: teacherCount,
              staff: staffCount,
              parents: parentCount,
              classes: classCount,
              sections: sectionCount,
            }
          : null,
        finance:
          canFees || canPayroll
            ? {
                outstanding: canFees ? feesOutstanding : null,
                collectedThisMonth: canFees ? feesCollectedThisMonth : null,
                payrollPendingThisMonth: canPayroll
                  ? payrollPendingThisMonth.total
                  : null,
                payrollPendingCount: canPayroll
                  ? payrollPendingThisMonth.count
                  : null,
              }
            : null,
        attendance: attendanceToday
          ? {
              today: attendanceToday.buckets,
              sectionsMarkedToday: attendanceToday.sectionsMarked,
            }
          : null,
        setup: canSchool
          ? {
              academicYears: academicYearCount,
              currentAcademicYear: currentYear ? currentYear.name : null,
              subjects: subjectCount,
              enrolledStudents: enrolledCount,
            }
          : null,
        feesTrend,
      })
    );
  } catch (err) {
    next(err);
  }
});
