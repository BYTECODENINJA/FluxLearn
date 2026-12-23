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
  listAttendanceQuery,
  bulkMarkAttendanceSchema,
  attendanceHistoryQuery,
  attendanceSummaryQuery,
} from "@fluxlearn/validation/attendance";
import {
  AcademicYear,
  AttendanceRecord,
  Class,
  Section,
  Enrollment,
  Student,
  type AttendanceStatus,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import {
  canActOnSection,
  resolveOwnSectionIds,
} from "../../services/scopes/teacher_scope.js";
import { linkedStudentIds } from "../../services/scopes/student_access.js";
import { tenantId } from "../../utils/params.js";

export const attendanceRouter: Router = Router();

attendanceRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

function startOfDayUtc(d: Date): Date {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

// GET /attendance?date=2026-05-14&sectionId=...
// Returns the section's active roster with any existing statuses for that day.
attendanceRouter.get(
  "/",
  requireAnyPermission("attendance:read:all", "attendance:read:own_classes"),
  validate({ query: listAttendanceQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { date, sectionId } = req.query as unknown as {
        date: Date;
        sectionId: string;
      };
      const sId = new Types.ObjectId(sectionId);

      // Tenant scope check first - cross-tenant queries surface as 404 rather
      // than 403 to avoid leaking section existence outside the owning tenant.
      const section = await withTenant(Section, ctx).findById(sId.toString());
      if (!section) throw new AppError("NOT_FOUND", "Section not found.", 404);

      const allowed = await canActOnSection(
        ctx,
        sId,
        "attendance:read:all",
        "attendance:read:own_classes"
      );
      if (!allowed)
        throw new AppError(
          "FORBIDDEN",
          "Cannot read attendance for this section.",
          403
        );

      const day = startOfDayUtc(date);

      // Roster = students with an active enrollment in this section.
      const enrollments = await withTenant(Enrollment, ctx).find({
        sectionId: sId,
        status: "active",
      });
      const studentIds = enrollments.map((e) => e.studentId);
      const students = await withTenant(Student, ctx).find({
        _id: { $in: studentIds },
      });

      const existing = await withTenant(AttendanceRecord, ctx).find({
        date: day,
        sectionId: sId,
      });
      const statusByStudent = new Map<
        string,
        { status: AttendanceStatus; note: string }
      >();
      for (const r of existing) {
        statusByStudent.set(r.studentId.toString(), {
          status: r.status,
          note: r.note,
        });
      }

      const rollByStudent = new Map(
        enrollments.map((e) => [e.studentId.toString(), e.rollNumber ?? ""])
      );
      const roster = students
        .map((s) => ({
          studentId: s._id.toString(),
          admissionNumber: s.admissionNumber,
          rollNumber: rollByStudent.get(s._id.toString()) || null,
          firstName: s.firstName,
          lastName: s.lastName,
          status: statusByStudent.get(s._id.toString())?.status ?? null,
          note: statusByStudent.get(s._id.toString())?.note ?? "",
        }))
        // Roll number first (numeric-aware), then name - the order a register is read in.
        .sort(
          (a, b) =>
            (a.rollNumber ?? "\uffff").localeCompare(
              b.rollNumber ?? "\uffff",
              undefined,
              {
                numeric: true,
              }
            ) ||
            a.lastName.localeCompare(b.lastName) ||
            a.firstName.localeCompare(b.firstName)
        );

      res.json(
        ok({ date: day.toISOString(), sectionId: sId.toString(), roster })
      );
    } catch (err) {
      next(err);
    }
  }
);

// GET /attendance/summary?date=2026-05-14
// One row per section: roster size, how many are marked, and the status mix.
// Admins (`attendance:read:all`) see every section of the current academic
// year; teachers see only the sections they lead.
attendanceRouter.get(
  "/summary",
  requireAnyPermission("attendance:read:all", "attendance:read:own_classes"),
  validate({ query: attendanceSummaryQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { date } = req.query as unknown as { date: Date };
      const day = startOfDayUtc(date);

      const currentYear = await withTenant(AcademicYear, ctx).findOne({
        isCurrent: true,
      });
      const classFilter: Record<string, unknown> = currentYear
        ? { academicYearId: currentYear._id }
        : {};
      const classes = await withTenant(Class, ctx)
        .find(classFilter)
        .select("name");
      const sectionFilter: Record<string, unknown> = {
        classId: { $in: classes.map((c) => c._id) },
      };
      if (!ctx.permissions.has("attendance:read:all")) {
        sectionFilter._id = { $in: await resolveOwnSectionIds(ctx) };
      }
      const sections = await withTenant(Section, ctx)
        .find(sectionFilter)
        .select("name classId");
      const sectionIds = sections.map((sec) => sec._id);

      const [enrollments, records] = await Promise.all([
        withTenant(Enrollment, ctx)
          .find({ sectionId: { $in: sectionIds }, status: "active" })
          .select("sectionId"),
        withTenant(AttendanceRecord, ctx)
          .find({ date: day, sectionId: { $in: sectionIds } })
          .select("sectionId status"),
      ]);

      const classById = new Map(classes.map((c) => [c._id.toString(), c.name]));
      const blank = () => ({
        enrolled: 0,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      });
      const bySection = new Map<string, ReturnType<typeof blank>>();
      for (const sec of sections) bySection.set(sec._id.toString(), blank());
      for (const e of enrollments)
        bySection.get(e.sectionId.toString())!.enrolled++;
      for (const r of records)
        bySection.get(r.sectionId.toString())![r.status]++;

      const rows = sections
        .map((sec) => {
          const c = bySection.get(sec._id.toString())!;
          return {
            sectionId: sec._id.toString(),
            sectionName: sec.name,
            classId: sec.classId.toString(),
            className: classById.get(sec.classId.toString()) ?? "",
            ...c,
            marked: c.present + c.absent + c.late + c.excused,
          };
        })
        .sort(
          (a, b) =>
            a.className.localeCompare(b.className, undefined, {
              numeric: true,
            }) ||
            a.sectionName.localeCompare(b.sectionName, undefined, {
              numeric: true,
            })
        );

      const totals = rows.reduce(
        (t, r) => ({
          sections: t.sections + 1,
          sectionsComplete:
            t.sectionsComplete +
            (r.enrolled > 0 && r.marked >= r.enrolled ? 1 : 0),
          enrolled: t.enrolled + r.enrolled,
          marked: t.marked + r.marked,
          present: t.present + r.present,
          absent: t.absent + r.absent,
          late: t.late + r.late,
          excused: t.excused + r.excused,
        }),
        {
          sections: 0,
          sectionsComplete: 0,
          enrolled: 0,
          marked: 0,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
        }
      );

      res.json(ok({ date: day.toISOString(), totals, sections: rows }));
    } catch (err) {
      next(err);
    }
  }
);

// POST /attendance - bulk-mark per section per date (upsert per student).
attendanceRouter.post(
  "/",
  requirePermission("attendance:mark"),
  validate({ body: bulkMarkAttendanceSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        date: Date;
        sectionId: string;
        entries: {
          studentId: string;
          status: AttendanceStatus;
          note: string;
        }[];
      };
      const sId = new Types.ObjectId(body.sectionId);

      // Scope check: marking is allowed if the teacher owns this section
      // (own_classes scope) OR has attendance:read:all (admins).
      const allowed = await canActOnSection(
        ctx,
        sId,
        "attendance:read:all",
        "attendance:read:own_classes"
      );
      if (!allowed)
        throw new AppError(
          "FORBIDDEN",
          "Cannot mark attendance for this section.",
          403
        );

      const section = await withTenant(Section, ctx).findById(sId.toString());
      if (!section) throw new AppError("NOT_FOUND", "Section not found.", 404);

      const day = startOfDayUtc(body.date);
      const studentIds = body.entries.map(
        (e) => new Types.ObjectId(e.studentId)
      );

      // Confirm every studentId is enrolled in this section (defence-in-depth).
      const enrollments = await withTenant(Enrollment, ctx).find({
        sectionId: sId,
        studentId: { $in: studentIds },
        status: "active",
      });
      const enrolled = new Set(enrollments.map((e) => e.studentId.toString()));
      for (const e of body.entries) {
        if (!enrolled.has(e.studentId)) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Student ${e.studentId} is not enrolled in this section.`,
            400
          );
        }
      }

      const schoolId = tenantId(ctx);
      // Upsert each row.
      const ops = body.entries.map((e) => ({
        updateOne: {
          filter: {
            schoolId,
            date: day,
            sectionId: sId,
            studentId: new Types.ObjectId(e.studentId),
            deletedAt: null,
          },
          update: {
            $setOnInsert: {
              schoolId,
              date: day,
              sectionId: sId,
              classId: section.classId,
              academicYearId: enrollments.find(
                (en) => en.studentId.toString() === e.studentId
              )!.academicYearId,
              studentId: new Types.ObjectId(e.studentId),
              createdBy: ctx.userId,
              deletedAt: null,
            },
            $set: {
              status: e.status,
              note: e.note,
              markedById: ctx.userId,
              updatedBy: ctx.userId,
            },
          },
          upsert: true,
        },
      }));
      const result = await AttendanceRecord.bulkWrite(ops, { ordered: false });

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "attendance.mark",
          resource: "attendance_record",
          resourceId: null,
          after: {
            date: day.toISOString(),
            sectionId: sId.toString(),
            count: body.entries.length,
            upserted: result.upsertedCount,
            modified: result.modifiedCount,
          },
        },
        meta(req)
      );

      res.status(200).json(
        ok({
          date: day.toISOString(),
          sectionId: sId.toString(),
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

// GET /attendance/history - for parent/student dashboards or reports.
attendanceRouter.get(
  "/history",
  requireAnyPermission("attendance:read:all", "attendance:read:own_classes"),
  validate({ query: attendanceHistoryQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, studentId, sectionId, from, to } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          studentId?: string;
          sectionId?: string;
          from?: Date;
          to?: Date;
        };
      const filter: Record<string, unknown> = {};
      if (studentId) filter.studentId = new Types.ObjectId(studentId);
      if (sectionId) filter.sectionId = new Types.ObjectId(sectionId);
      if (from || to) {
        filter.date = {
          ...(from ? { $gte: startOfDayUtc(from) } : {}),
          ...(to ? { $lte: startOfDayUtc(to) } : {}),
        };
      }
      // `attendance:read:own_classes`: teachers see their own sections;
      // students and parents see their own / their children's records.
      if (!ctx.permissions.has("attendance:read:all")) {
        const [ownSections, linked] = await Promise.all([
          resolveOwnSectionIds(ctx),
          linkedStudentIds(ctx),
        ]);
        const ownStudents = [
          ...(linked.self ? [linked.self] : []),
          ...linked.children,
        ];
        filter.$or = [
          { sectionId: { $in: ownSections } },
          { studentId: { $in: ownStudents } },
        ];
      }
      const skip = (page - 1) * pageSize;
      const repo = withTenant(AttendanceRecord, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ date: -1 }).skip(skip).limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(
        ok(
          items.map((d) => d.toJSON()),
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
