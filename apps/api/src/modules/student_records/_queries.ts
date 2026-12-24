// Read-side queries for one student's record, shared by /student-records
// (any authorized viewer) and /me (the student's or parent's own dashboard).
// Callers authorize first; every query here is tenant-scoped.

import { Types } from "mongoose";
import {
  AttendanceRecord,
  Exam,
  Grade,
  Subject,
  gradeLetterFor,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";

function rate(present: number, late: number, total: number): number {
  // Late counts as attended, matching the attendance overview.
  return total === 0 ? 0 : Math.round(((present + late) / total) * 1000) / 10;
}

export async function attendanceSummaryFor(
  ctx: TenantContext,
  studentId: Types.ObjectId,
  from: Date,
  to: Date
) {
  const records = await withTenant(AttendanceRecord, ctx)
    .find({ studentId, date: { $gte: from, $lte: to } })
    .sort({ date: -1 })
    .select("date status note sectionId");
  const counts = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const r of records) counts[r.status]++;
  return {
    records: records.map((r) => ({
      date: r.date.toISOString(),
      status: r.status,
      note: r.note,
    })),
    summary: {
      ...counts,
      total: records.length,
      rate: rate(counts.present, counts.late, records.length),
    },
  };
}

export async function gradesFor(ctx: TenantContext, studentId: Types.ObjectId) {
  const grades = await withTenant(Grade, ctx)
    .find({ studentId })
    .sort({ createdAt: -1 });
  const examIds = [...new Set(grades.map((g) => g.examId.toString()))];
  const subjectIds = [...new Set(grades.map((g) => g.subjectId.toString()))];
  const [exams, subjects] = await Promise.all([
    withTenant(Exam, ctx)
      .find({ _id: { $in: examIds.map((i) => new Types.ObjectId(i)) } })
      .select("name startDate endDate maxMarks"),
    withTenant(Subject, ctx)
      .find({ _id: { $in: subjectIds.map((i) => new Types.ObjectId(i)) } })
      .select("name code"),
  ]);
  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const byExam = new Map(
    exams.map((e) => [
      e._id.toString(),
      {
        exam: {
          _id: e._id.toString(),
          name: e.name,
          startDate: e.startDate.toISOString(),
          endDate: e.endDate.toISOString(),
        },
        subjects: [] as {
          subjectId: string;
          subject: string;
          code: string;
          marksObtained: number;
          maxMarks: number;
          percentage: number;
          letter: string;
          remark: string;
        }[],
      },
    ])
  );
  for (const g of grades) {
    const bucket = byExam.get(g.examId.toString());
    if (!bucket) continue;
    const subject = subjectById.get(g.subjectId.toString());
    bucket.subjects.push({
      subjectId: g.subjectId.toString(),
      subject: subject?.name ?? "Subject",
      code: subject?.code ?? "",
      marksObtained: g.marksObtained,
      maxMarks: g.maxMarks,
      percentage: g.percentage,
      letter: g.letter,
      remark: g.remark,
    });
  }
  return Array.from(byExam.values())
    .map((b) => {
      const obtained = b.subjects.reduce((s, r) => s + r.marksObtained, 0);
      const max = b.subjects.reduce((s, r) => s + r.maxMarks, 0);
      const percentage =
        max === 0 ? 0 : Math.round((obtained / max) * 10000) / 100;
      b.subjects.sort((a, c) => a.subject.localeCompare(c.subject));
      return {
        ...b,
        totals: {
          marksObtained: obtained,
          maxMarks: max,
          percentage,
          letter: gradeLetterFor(percentage),
        },
      };
    })
    .sort((a, b) => b.exam.startDate.localeCompare(a.exam.startDate));
}
