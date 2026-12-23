// Read-side aggregates for the admin profile pages (teacher, staff, parent).
// Each block is included only when the caller holds the permission that
// guards the same data elsewhere; all reads go through withTenant.

import type { Types } from "mongoose";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { startOfDayUtc } from "../../utils/dates.js";
import { currentEnrollments, enrichSections } from "../academics/_enrich.js";
import {
  Class,
  SalaryRecord,
  Section,
  StaffAttendance,
  Student,
  Subject,
} from "@fluxlearn/db";

type Who = { teacherId: Types.ObjectId } | { staffId: Types.ObjectId };

type AttendanceStatus = "present" | "absent" | "late" | "excused";
interface AttendanceRecord {
  date: Date;
  status: AttendanceStatus;
  note?: string | null;
}
interface PayslipRecord {
  _id: Types.ObjectId;
  payslipNumber: string;
  year: number;
  month: number;
  netAmount: number;
  status: string;
  paidAt: Date | null;
}

export async function employeeRecords(ctx: TenantContext, who: Who) {
  const has = (p: Parameters<typeof ctx.permissions.has>[0]) =>
    ctx.permissions.has(p);
  const today = startOfDayUtc(new Date());
  const since = new Date(today.getTime() - 89 * 86_400_000);
  const [attendance, payslips] = await Promise.all([
    has("staff_attendance:read:all")
      ? withTenant(StaffAttendance, ctx)
          .find({ ...who, date: { $gte: since, $lte: today } })
          .sort({ date: -1 })
      : null,
    has("salary:read:all")
      ? withTenant(SalaryRecord, ctx)
          .find({ ...who, status: { $ne: "cancelled" } })
          .sort({ year: -1, month: -1 })
          .limit(12)
      : null,
  ]);
  let summary = null;
  if (attendance) {
    const counts = { present: 0, absent: 0, late: 0, excused: 0 };
    for (const r of attendance) counts[r.status]++;
    const total = attendance.length;
    summary = {
      ...counts,
      total,
      rate:
        total === 0
          ? 0
          : Math.round(((counts.present + counts.late) / total) * 1000) / 10,
    };
  }
  return {
    attendance: attendance
      ? {
          summary,
          records: attendance.slice(0, 30).map((r) => ({
            date: r.date.toISOString(),
            status: r.status,
            note: r.note,
          })),
        }
      : null,
    payslips: payslips
      ? payslips.map((p) => ({
          _id: p._id.toString(),
          payslipNumber: p.payslipNumber,
          year: p.year,
          month: p.month,
          netAmount: p.netAmount,
          status: p.status,
          paidAt: p.paidAt,
        }))
      : null,
  };
}

export async function teacherTeaching(
  ctx: TenantContext,
  teacherId: Types.ObjectId,
  subjectIds: Types.ObjectId[]
) {
  const [sections, homerooms, subjects] = await Promise.all([
    withTenant(Section, ctx).find({ teacherId }).sort({ name: 1 }),
    withTenant(Class, ctx).find({ classTeacherId: teacherId }).select("name"),
    withTenant(Subject, ctx)
      .find({ _id: { $in: subjectIds } })
      .select("name code"),
  ]);
  return {
    sections: await enrichSections(ctx, sections),
    homeroomClasses: homerooms.map((c) => ({
      _id: c._id.toString(),
      name: c.name,
    })),
    subjects: subjects.map((s) => ({
      _id: s._id.toString(),
      name: s.name,
      code: s.code,
    })),
  };
}

export async function parentChildren(
  ctx: TenantContext,
  parentId: Types.ObjectId
) {
  const children = await withTenant(Student, ctx)
    .find({ parentIds: parentId })
    .sort({ firstName: 1 });
  const placements = await currentEnrollments(
    ctx,
    children.map((c) => c._id)
  );
  return children.map((c) => ({
    _id: c._id.toString(),
    name: `${c.firstName} ${c.lastName}`,
    admissionNumber: c.admissionNumber,
    placement: placements.get(c._id.toString()) ?? null,
  }));
}
