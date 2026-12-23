import { Router, type Request } from "express";
import { Types } from "mongoose";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import {
  listStaffAttendanceQuery,
  bulkMarkStaffAttendanceSchema,
} from "@fluxlearn/validation/attendance";
import {
  StaffAttendance,
  Teacher,
  Staff,
  type AttendanceStatus,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { tenantId } from "../../utils/params.js";
import { ok } from "../../utils/envelope.js";

export const staffAttendanceRouter: Router = Router();
staffAttendanceRouter.use(requireAuth, requireTenant, generalRateLimit);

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

// GET /staff-attendance?date=...
// Returns the combined roster of teachers + non-teaching staff for the day.
staffAttendanceRouter.get(
  "/",
  requirePermission("staff_attendance:read:all"),
  validate({ query: listStaffAttendanceQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { date } = req.query as unknown as { date: Date };
      const day = startOfDayUtc(date);

      const [teachers, staff, existing] = await Promise.all([
        withTenant(Teacher, ctx).find(),
        withTenant(Staff, ctx).find(),
        withTenant(StaffAttendance, ctx).find({ date: day }),
      ]);

      const byTeacher = new Map<
        string,
        { status: AttendanceStatus; note: string }
      >();
      const byStaff = new Map<
        string,
        { status: AttendanceStatus; note: string }
      >();
      for (const e of existing) {
        if (e.teacherId)
          byTeacher.set(e.teacherId.toString(), {
            status: e.status,
            note: e.note,
          });
        if (e.staffId)
          byStaff.set(e.staffId.toString(), { status: e.status, note: e.note });
      }

      res.json(
        ok({
          date: day.toISOString(),
          teachers: teachers.map((t) => ({
            teacherId: t._id.toString(),
            employeeId: t.employeeId,
            firstName: t.firstName,
            lastName: t.lastName,
            status: byTeacher.get(t._id.toString())?.status ?? null,
            note: byTeacher.get(t._id.toString())?.note ?? "",
          })),
          staff: staff.map((s) => ({
            staffId: s._id.toString(),
            employeeId: s.employeeId,
            firstName: s.firstName,
            lastName: s.lastName,
            department: s.department,
            status: byStaff.get(s._id.toString())?.status ?? null,
            note: byStaff.get(s._id.toString())?.note ?? "",
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

staffAttendanceRouter.post(
  "/",
  requirePermission("staff_attendance:mark"),
  validate({ body: bulkMarkStaffAttendanceSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        date: Date;
        entries: {
          teacherId?: string;
          staffId?: string;
          status: AttendanceStatus;
          note: string;
        }[];
      };
      const day = startOfDayUtc(body.date);

      const schoolId = tenantId(ctx);
      const ops = body.entries.map((e) => {
        const teacherId = e.teacherId ? new Types.ObjectId(e.teacherId) : null;
        const staffId = e.staffId ? new Types.ObjectId(e.staffId) : null;
        const filter: Record<string, unknown> = {
          schoolId,
          date: day,
          deletedAt: null,
        };
        if (teacherId) filter.teacherId = teacherId;
        if (staffId) filter.staffId = staffId;
        return {
          updateOne: {
            filter,
            update: {
              $setOnInsert: {
                schoolId,
                date: day,
                teacherId,
                staffId,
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
        };
      });
      const result = await StaffAttendance.bulkWrite(ops, { ordered: false });

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "staff_attendance.mark",
          resource: "staff_attendance",
          resourceId: null,
          after: {
            date: day.toISOString(),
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
