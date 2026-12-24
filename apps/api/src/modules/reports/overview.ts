// GET /reports/overview "reports & dashboards". Four school-wide
// views, each shown only to roles that can already read the underlying data:
//   attendance by class + chronic absentees   (attendance:read:all)
//   fee defaulters                            (fee:read:tenant)
//   class results for one exam                (grade:read:all)
// Every aggregate $match pins schoolId (tenant isolation) and deletedAt: null.

import type { RequestHandler } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import {
  AttendanceRecord,
  Class,
  Exam,
  FeeInvoice,
  Grade,
  School,
  Section,
  Student,
} from "@fluxlearn/db";
import { objectId } from "@fluxlearn/validation/common";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { dayRange, startOfDayUtc } from "../../utils/dates.js";
import { ok } from "../../utils/envelope.js";
import { tenantId } from "../../utils/params.js";

export const reportsOverviewQuery = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    examId: objectId.optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "`from` must be on or before `to`.",
    path: ["from"],
  });

const CHRONIC_THRESHOLD = 75; // % attended (present + late)
const MIN_DAYS = 5;
const PASS_MARK = 40; // % - letter "E" and above (gradeLetterFor)

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;
}

async function studentNames(ctx: TenantContext, ids: Types.ObjectId[]) {
  const rows = await withTenant(Student, ctx)
    .find({ _id: { $in: ids } })
    .select("firstName lastName admissionNumber");
  return new Map(
    rows.map((s) => [
      s._id.toString(),
      {
        name: `${s.firstName} ${s.lastName}`,
        admissionNumber: s.admissionNumber,
      },
    ])
  );
}

async function attendanceReport(ctx: TenantContext, from: Date, to: Date) {
  const schoolId = tenantId(ctx);
  const match = { schoolId, deletedAt: null, date: { $gte: from, $lte: to } };
  const [byClass, byStudent] = await Promise.all([
    AttendanceRecord.aggregate<{ _id: Types.ObjectId; statuses: string[] }>([
      { $match: match },
      { $group: { _id: "$classId", statuses: { $push: "$status" } } },
    ]),
    AttendanceRecord.aggregate<{
      _id: Types.ObjectId;
      total: number;
      attended: number;
      absent: number;
      classId: Types.ObjectId;
    }>([
      { $match: match },
      {
        $group: {
          _id: "$studentId",
          total: { $sum: 1 },
          attended: {
            $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] },
          },
          absent: { $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] } },
          classId: { $last: "$classId" },
        },
      },
      { $match: { total: { $gte: MIN_DAYS } } },
      {
        $addFields: {
          rate: { $multiply: [{ $divide: ["$attended", "$total"] }, 100] },
        },
      },
      { $match: { rate: { $lt: CHRONIC_THRESHOLD } } },
      { $sort: { rate: 1 } },
      { $limit: 50 },
    ]),
  ]);

  const classIds = [
    ...byClass.map((c) => c._id),
    ...byStudent.map((s) => s.classId),
  ];
  const [classes, names] = await Promise.all([
    withTenant(Class, ctx)
      .find({ _id: { $in: classIds } })
      .select("name"),
    studentNames(
      ctx,
      byStudent.map((s) => s._id)
    ),
  ]);
  const className = new Map(classes.map((c) => [c._id.toString(), c.name]));

  return {
    byClass: byClass
      .map((c) => {
        const counts = { present: 0, absent: 0, late: 0, excused: 0 };
        for (const s of c.statuses)
          if (s in counts) counts[s as keyof typeof counts]++;
        const total = c.statuses.length;
        return {
          classId: c._id.toString(),
          className: className.get(c._id.toString()) ?? "Class",
          ...counts,
          total,
          rate: pct(counts.present + counts.late, total),
        };
      })
      .sort((a, b) =>
        a.className.localeCompare(b.className, undefined, { numeric: true })
      ),
    chronicAbsentees: byStudent.map((s) => ({
      studentId: s._id.toString(),
      name: names.get(s._id.toString())?.name ?? "Student",
      admissionNumber: names.get(s._id.toString())?.admissionNumber ?? "",
      className: className.get(s.classId.toString()) ?? null,
      daysRecorded: s.total,
      daysAbsent: s.absent,
      rate: pct(s.attended, s.total),
    })),
    threshold: CHRONIC_THRESHOLD,
  };
}

async function feeDefaulters(ctx: TenantContext) {
  const today = startOfDayUtc(new Date());
  const rows = await FeeInvoice.aggregate<{
    _id: Types.ObjectId;
    overdue: number;
    invoices: number;
    oldestDue: Date;
  }>([
    {
      $match: {
        schoolId: tenantId(ctx),
        deletedAt: null,
        status: { $in: ["pending", "partial"] },
        dueDate: { $lt: today },
      },
    },
    {
      $group: {
        _id: "$studentId",
        overdue: {
          $sum: {
            $subtract: [
              "$totalAmount",
              { $add: ["$amountPaid", "$amountWaived"] },
            ],
          },
        },
        invoices: { $sum: 1 },
        oldestDue: { $min: "$dueDate" },
      },
    },
    { $match: { overdue: { $gt: 0 } } },
    { $sort: { overdue: -1 } },
    { $limit: 100 },
  ]);
  const names = await studentNames(
    ctx,
    rows.map((r) => r._id)
  );
  return {
    totalOverdue: rows.reduce((s, r) => s + r.overdue, 0),
    students: rows.map((r) => ({
      studentId: r._id.toString(),
      name: names.get(r._id.toString())?.name ?? "Student",
      admissionNumber: names.get(r._id.toString())?.admissionNumber ?? "",
      overdue: r.overdue,
      invoices: r.invoices,
      oldestDue: r.oldestDue.toISOString(),
      daysOverdue: Math.floor(
        (today.getTime() - startOfDayUtc(r.oldestDue).getTime()) / 86_400_000
      ),
    })),
  };
}

async function classResults(ctx: TenantContext, examId: string | undefined) {
  const exams = await withTenant(Exam, ctx)
    .find()
    .sort({ startDate: -1 })
    .limit(30)
    .select("name startDate");
  const exam = examId
    ? exams.find((e) => e._id.toString() === examId)
    : exams[0];
  const examList = exams.map((e) => ({ _id: e._id.toString(), name: e.name }));
  if (!exam) return { exam: null, exams: examList, classes: [] };

  // One row per student: their overall % across subjects in this exam.
  const perStudent = await Grade.aggregate<{
    _id: { studentId: Types.ObjectId; sectionId: Types.ObjectId };
    obtained: number;
    max: number;
  }>([
    { $match: { schoolId: tenantId(ctx), deletedAt: null, examId: exam._id } },
    {
      $group: {
        _id: { studentId: "$studentId", sectionId: "$sectionId" },
        obtained: { $sum: "$marksObtained" },
        max: { $sum: "$maxMarks" },
      },
    },
  ]);
  const sections = await withTenant(Section, ctx)
    .find({ _id: { $in: perStudent.map((p) => p._id.sectionId) } })
    .select("classId");
  const classOf = new Map(
    sections.map((s) => [s._id.toString(), s.classId.toString()])
  );
  const classes = await withTenant(Class, ctx)
    .find({ _id: { $in: sections.map((s) => s.classId) } })
    .select("name");
  const className = new Map(classes.map((c) => [c._id.toString(), c.name]));
  const names = await studentNames(
    ctx,
    perStudent.map((p) => p._id.studentId)
  );

  const byClass = new Map<
    string,
    {
      students: number;
      sum: number;
      passed: number;
      top: { name: string; percentage: number } | null;
    }
  >();
  for (const p of perStudent) {
    const cid = classOf.get(p._id.sectionId.toString());
    if (!cid) continue;
    const percentage = p.max === 0 ? 0 : (p.obtained / p.max) * 100;
    const entry = byClass.get(cid) ?? {
      students: 0,
      sum: 0,
      passed: 0,
      top: null,
    };
    entry.students++;
    entry.sum += percentage;
    if (percentage >= PASS_MARK) entry.passed++;
    if (!entry.top || percentage > entry.top.percentage) {
      entry.top = {
        name: names.get(p._id.studentId.toString())?.name ?? "Student",
        percentage: Math.round(percentage * 10) / 10,
      };
    }
    byClass.set(cid, entry);
  }

  return {
    exam: { _id: exam._id.toString(), name: exam.name },
    exams: examList,
    passMark: PASS_MARK,
    classes: Array.from(byClass.entries())
      .map(([cid, e]) => ({
        classId: cid,
        className: className.get(cid) ?? "Class",
        students: e.students,
        average: Math.round((e.sum / e.students) * 10) / 10,
        passRate: pct(e.passed, e.students),
        top: e.top,
      }))
      .sort((a, b) =>
        a.className.localeCompare(b.className, undefined, { numeric: true })
      ),
  };
}

export const reportsOverview: RequestHandler = async (req, res, next) => {
  try {
    const ctx = req.ctx!;
    const q = req.query as unknown as {
      from?: Date;
      to?: Date;
      examId?: string;
    };
    // Default: the current month so far.
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );
    const range = dayRange(q.from ?? monthStart, q.to);
    const has = (p: Parameters<typeof ctx.permissions.has>[0]) =>
      ctx.permissions.has(p);

    const [school, attendance, fees, results] = await Promise.all([
      School.findById(tenantId(ctx)).select("currency locale"),
      has("attendance:read:all")
        ? attendanceReport(ctx, range.from, range.to)
        : null,
      has("fee:read:tenant") ? feeDefaulters(ctx) : null,
      has("grade:read:all") ? classResults(ctx, q.examId) : null,
    ]);
    res.json(
      ok({
        range: { from: range.from.toISOString(), to: range.to.toISOString() },
        currency: school?.currency ?? "USD",
        locale: school?.locale ?? "en-US",
        attendance,
        fees,
        results,
        canExport: has("report:export"),
      })
    );
  } catch (err) {
    next(err);
  }
};
