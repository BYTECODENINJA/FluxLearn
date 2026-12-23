import { Router, type Request } from "express";
import { Types } from "mongoose";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
  requireAnyPermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import {
  listGradesQuery,
  bulkEnterGradesSchema,
} from "@fluxlearn/validation/gradebook";
import {
  Grade,
  Exam,
  Section,
  Subject,
  Enrollment,
  Student,
  gradeLetterFor,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { tenantId } from "../../utils/params.js";
import { ok, AppError } from "../../utils/envelope.js";
import { canActOnSection } from "../../services/scopes/teacher_scope.js";

export const gradesRouter: Router = Router();
gradesRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

// GET /grades?examId&sectionId&subjectId - section's roster with marks.
gradesRouter.get(
  "/",
  // Admins read every section (`:all`); teachers only their own (`:own_classes`,
  // narrowed again by canActOnSection below).
  requireAnyPermission("grade:read:all", "grade:read:own_classes"),
  validate({ query: listGradesQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { examId, sectionId, subjectId } = req.query as unknown as {
        examId: string;
        sectionId: string;
        subjectId: string;
      };
      const sId = new Types.ObjectId(sectionId);
      const allowed = await canActOnSection(
        ctx,
        sId,
        "grade:read:all",
        "grade:read:own_classes"
      );
      if (!allowed)
        throw new AppError(
          "FORBIDDEN",
          "Cannot read grades for this section.",
          403
        );

      const [exam, section, subject] = await Promise.all([
        withTenant(Exam, ctx).findById(examId),
        withTenant(Section, ctx).findById(sId.toString()),
        withTenant(Subject, ctx).findById(subjectId),
      ]);
      if (!exam || !section || !subject) {
        throw new AppError(
          "NOT_FOUND",
          "Exam, section, or subject not found.",
          404
        );
      }

      const enrollments = await withTenant(Enrollment, ctx).find({
        sectionId: sId,
        academicYearId: exam.academicYearId,
        status: "active",
      });
      const studentIds = enrollments.map((e) => e.studentId);
      const students = await withTenant(Student, ctx).find({
        _id: { $in: studentIds },
      });
      const existing = await withTenant(Grade, ctx).find({
        examId: exam._id,
        sectionId: sId,
        subjectId: subject._id,
      });
      const byStudent = new Map(
        existing.map((g) => [g.studentId.toString(), g])
      );

      const rows = students.map((s) => {
        const g = byStudent.get(s._id.toString());
        return {
          studentId: s._id.toString(),
          admissionNumber: s.admissionNumber,
          firstName: s.firstName,
          lastName: s.lastName,
          marksObtained: g?.marksObtained ?? null,
          percentage: g?.percentage ?? null,
          letter: g?.letter ?? null,
          remark: g?.remark ?? "",
        };
      });

      res.json(
        ok({
          examId: exam._id.toString(),
          sectionId: sId.toString(),
          subjectId: subject._id.toString(),
          maxMarks: exam.maxMarks,
          rows,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

// POST /grades - bulk-enter; each entry upserts the (exam, section, subject, student) row.
gradesRouter.post(
  "/",
  requirePermission("grade:enter"),
  validate({ body: bulkEnterGradesSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        examId: string;
        subjectId: string;
        sectionId: string;
        entries: { studentId: string; marksObtained: number; remark: string }[];
      };
      const sId = new Types.ObjectId(body.sectionId);
      const allowed = await canActOnSection(
        ctx,
        sId,
        "grade:read:all",
        "grade:read:own_classes"
      );
      if (!allowed)
        throw new AppError(
          "FORBIDDEN",
          "Cannot enter grades for this section.",
          403
        );

      const [exam, section, subject] = await Promise.all([
        withTenant(Exam, ctx).findById(body.examId),
        withTenant(Section, ctx).findById(sId.toString()),
        withTenant(Subject, ctx).findById(body.subjectId),
      ]);
      if (!exam || !section || !subject) {
        throw new AppError(
          "NOT_FOUND",
          "Exam, section, or subject not found.",
          404
        );
      }

      // Confirm every student is enrolled in this section / academic year.
      const studentIds = body.entries.map(
        (e) => new Types.ObjectId(e.studentId)
      );
      const enrollments = await withTenant(Enrollment, ctx).find({
        sectionId: sId,
        academicYearId: exam.academicYearId,
        studentId: { $in: studentIds },
        status: "active",
      });
      const enrolled = new Set(enrollments.map((e) => e.studentId.toString()));
      for (const e of body.entries) {
        if (!enrolled.has(e.studentId)) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Student ${e.studentId} is not in this section for the exam's academic year.`,
            400
          );
        }
        if (e.marksObtained > exam.maxMarks) {
          throw new AppError(
            "VALIDATION_ERROR",
            `marksObtained > maxMarks for student ${e.studentId}.`,
            400
          );
        }
      }

      const schoolId = tenantId(ctx);
      // Upsert each row; we compute percentage + letter here too so bulk-write
      // doesn't have to run the schema pre('save') hook (it doesn't for bulkWrite).
      const ops = body.entries.map((e) => {
        const pct = Math.max(
          0,
          Math.min(100, (e.marksObtained / exam.maxMarks) * 100)
        );
        const percentage = Math.round(pct * 100) / 100;
        return {
          updateOne: {
            filter: {
              schoolId,
              examId: exam._id,
              studentId: new Types.ObjectId(e.studentId),
              subjectId: subject._id,
              deletedAt: null,
            },
            update: {
              $setOnInsert: {
                schoolId,
                examId: exam._id,
                studentId: new Types.ObjectId(e.studentId),
                subjectId: subject._id,
                sectionId: sId,
                createdBy: ctx.userId,
                deletedAt: null,
              },
              $set: {
                marksObtained: e.marksObtained,
                maxMarks: exam.maxMarks,
                percentage,
                letter: gradeLetterFor(percentage),
                remark: e.remark,
                enteredById: ctx.userId,
                updatedBy: ctx.userId,
              },
            },
            upsert: true,
          },
        };
      });
      const result = await Grade.bulkWrite(ops, { ordered: false });

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "grade.enter",
          resource: "grade",
          resourceId: null,
          after: {
            examId: exam._id.toString(),
            sectionId: sId.toString(),
            subjectId: subject._id.toString(),
            count: body.entries.length,
            upserted: result.upsertedCount,
            modified: result.modifiedCount,
          },
        },
        meta(req)
      );

      res.json(
        ok({
          examId: exam._id.toString(),
          sectionId: sId.toString(),
          subjectId: subject._id.toString(),
          upserted: result.upsertedCount,
          modified: result.modifiedCount,
          total: body.entries.length,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
