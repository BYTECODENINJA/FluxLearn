// Leave requests. Students, parents (for a linked child), teachers
// and staff ask; approvers decide. Approval writes "excused" attendance for
// the school days covered, unless the person was already marked present/late.
//   GET  /leave?scope=mine|all&status=
//   POST /leave
//   POST /leave/:id/cancel
//   POST /leave/:id/decide

import { Router, type Request } from "express";
import { Types } from "mongoose";
import {
  AttendanceRecord,
  LeaveRequest,
  StaffAttendance,
  User,
} from "@fluxlearn/db";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createLeaveSchema,
  decideLeaveSchema,
  listLeaveQuery,
  type CreateLeaveInput,
  type DecideLeaveInput,
} from "@fluxlearn/validation/operations";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import {
  linkedStudentIds,
  resolveMemberLinks,
} from "../../services/scopes/student_access.js";
import type { TenantContext } from "../../types/context.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";
import { currentEnrollments } from "../academics/_enrich.js";
import {
  audit,
  pageMeta,
  personNames,
  reqMeta,
  schoolDays,
} from "./_shared.js";

export const leaveRouter: Router = Router();
leaveRouter.use(requireAuth, requireTenant, generalRateLimit);

type LeaveDoc = NonNullable<Awaited<ReturnType<typeof LeaveRequest.findOne>>>;

async function shape(ctx: TenantContext, rows: LeaveDoc[]) {
  const [students, teachers, staff, users] = await Promise.all([
    personNames(
      ctx,
      "student",
      rows.map((r) => r.studentId)
    ),
    personNames(
      ctx,
      "teacher",
      rows.map((r) => r.teacherId)
    ),
    personNames(
      ctx,
      "staff",
      rows.map((r) => r.staffId)
    ),
    // Users are platform documents; ids come from tenant-scoped leave rows.
    User.find({
      _id: {
        $in: rows.flatMap((r) => [
          r.requesterUserId,
          ...(r.decidedById ? [r.decidedById] : []),
        ]),
      },
    }).select("firstName lastName"),
  ]);
  const userName = new Map(
    users.map((u) => [u._id.toString(), `${u.firstName} ${u.lastName}`])
  );
  return rows.map((r) => ({
    _id: r._id.toString(),
    subject: r.subject,
    person:
      (r.studentId && students.get(r.studentId.toString())) ||
      (r.teacherId && teachers.get(r.teacherId.toString())) ||
      (r.staffId && staff.get(r.staffId.toString())) ||
      "Unknown",
    studentId: r.studentId?.toString() ?? null,
    type: r.type,
    fromDate: r.fromDate.toISOString(),
    toDate: r.toDate.toISOString(),
    days: schoolDays(r.fromDate, r.toDate).length,
    reason: r.reason,
    status: r.status,
    requestedBy: userName.get(r.requesterUserId.toString()) ?? null,
    isMine: r.requesterUserId.equals(ctx.userId),
    decidedBy: r.decidedById
      ? (userName.get(r.decidedById.toString()) ?? null)
      : null,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    decisionNote: r.decisionNote,
    createdAt: r.createdAt.toISOString(),
  }));
}

leaveRouter.get(
  "/",
  validate({ query: listLeaveQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, status, scope } = req.query as unknown as {
        page: number;
        pageSize: number;
        status?: string;
        scope: "mine" | "all";
      };
      if (scope === "all" && !ctx.permissions.has("leave:read:all")) {
        throw new AppError(
          "FORBIDDEN",
          "Missing permission: leave:read:all",
          403
        );
      }
      if (scope === "mine" && !ctx.permissions.has("leave:request")) {
        throw new AppError(
          "FORBIDDEN",
          "Missing permission: leave:request",
          403
        );
      }
      const filter: Record<string, unknown> =
        scope === "mine" ? { requesterUserId: ctx.userId } : {};
      if (status) filter.status = status;
      const repo = withTenant(LeaveRequest, ctx);
      const [rows, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ status: 1, fromDate: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(ok(await shape(ctx, rows), pageMeta(page, pageSize, total)));
    } catch (err) {
      next(err);
    }
  }
);

leaveRouter.post(
  "/",
  requirePermission("leave:request"),
  validate({ body: createLeaveSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as CreateLeaveInput;
      const links = await resolveMemberLinks(ctx);
      let who: { subject: "student" | "teacher" | "staff"; id: Types.ObjectId };
      if (body.studentId) {
        const linked = await linkedStudentIds(ctx, links);
        const sid = new Types.ObjectId(body.studentId);
        const mine =
          linked.self?.equals(sid) ||
          linked.children.some((c) => c.equals(sid));
        if (!mine) {
          throw new AppError(
            "FORBIDDEN",
            "You can only ask leave for your own children.",
            403
          );
        }
        who = { subject: "student", id: sid };
      } else if (links.studentId) {
        who = { subject: "student", id: links.studentId };
      } else if (links.teacherId) {
        who = { subject: "teacher", id: links.teacherId };
      } else if (links.staffId) {
        who = { subject: "staff", id: links.staffId };
      } else {
        throw new AppError(
          "VALIDATION_ERROR",
          links.parentId
            ? "Choose which child the leave is for."
            : "Your account isn't linked to a student, teacher or staff record.",
          400
        );
      }
      const created = await withTenant(LeaveRequest, ctx).create({
        requesterUserId: ctx.userId,
        subject: who.subject,
        studentId: who.subject === "student" ? who.id : null,
        teacherId: who.subject === "teacher" ? who.id : null,
        staffId: who.subject === "staff" ? who.id : null,
        type: body.type,
        fromDate: body.fromDate,
        toDate: body.toDate,
        reason: body.reason,
        status: "pending",
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "leave.request",
          resource: "leave_request",
          resourceId: created._id,
          after: {
            subject: who.subject,
            type: body.type,
            from: body.fromDate,
            to: body.toDate,
          },
        },
        reqMeta(req)
      );
      const [shaped] = await shape(ctx, [created]);
      res.status(201).json(ok(shaped));
    } catch (err) {
      next(err);
    }
  }
);

async function load(req: Request): Promise<LeaveDoc> {
  const doc = await withTenant(LeaveRequest, req.ctx!).findById(
    paramId(req).toString()
  );
  if (!doc) throw new AppError("NOT_FOUND", "Leave request not found.", 404);
  return doc;
}

leaveRouter.post(
  "/:id/cancel",
  requirePermission("leave:request"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await load(req);
      if (!doc.requesterUserId.equals(ctx.userId)) {
        throw new AppError(
          "FORBIDDEN",
          "Only the person who asked can cancel this request.",
          403
        );
      }
      if (doc.status !== "pending") {
        throw new AppError(
          "CONFLICT",
          "Only pending requests can be cancelled.",
          409
        );
      }
      await withTenant(LeaveRequest, ctx).updateOne(
        { _id: doc._id },
        { $set: { status: "cancelled" } }
      );
      await auditLogger.log(
        {
          ...audit(req),
          action: "leave.cancel",
          resource: "leave_request",
          resourceId: doc._id,
        },
        reqMeta(req)
      );
      res.json(ok({ status: "cancelled" }));
    } catch (err) {
      next(err);
    }
  }
);

// Approved leave -> "excused" on each school day it covers. Days already marked
// present or late stay as they are (the person came in after all).
async function applyExcused(
  ctx: TenantContext,
  doc: LeaveDoc
): Promise<number> {
  const days = schoolDays(doc.fromDate, doc.toDate);
  if (days.length === 0) return 0;
  const note = `Approved leave (${doc.type})`;
  let written = 0;
  if (doc.studentId) {
    const placement = (await currentEnrollments(ctx, [doc.studentId])).get(
      doc.studentId.toString()
    );
    if (!placement || !placement.classId) return 0;
    const existing = await withTenant(AttendanceRecord, ctx).find({
      studentId: doc.studentId,
      date: { $in: days },
    });
    const byDay = new Map(existing.map((r) => [r.date.getTime(), r]));
    for (const day of days) {
      const rec = byDay.get(day.getTime());
      if (!rec) {
        await withTenant(AttendanceRecord, ctx).create({
          date: day,
          sectionId: new Types.ObjectId(placement.sectionId),
          classId: new Types.ObjectId(placement.classId),
          academicYearId: new Types.ObjectId(placement.academicYearId),
          studentId: doc.studentId,
          status: "excused",
          note,
          markedById: ctx.userId,
        });
        written++;
      } else if (rec.status === "absent") {
        await withTenant(AttendanceRecord, ctx).updateOne(
          { _id: rec._id },
          { $set: { status: "excused", note, markedById: ctx.userId } }
        );
        written++;
      }
    }
    return written;
  }
  const who = doc.teacherId
    ? { teacherId: doc.teacherId }
    : { staffId: doc.staffId };
  const existing = await withTenant(StaffAttendance, ctx).find({
    ...who,
    date: { $in: days },
  });
  const byDay = new Map(existing.map((r) => [r.date.getTime(), r]));
  for (const day of days) {
    const rec = byDay.get(day.getTime());
    if (!rec) {
      await withTenant(StaffAttendance, ctx).create({
        date: day,
        teacherId: doc.teacherId,
        staffId: doc.staffId,
        status: "excused",
        note,
        markedById: ctx.userId,
      });
      written++;
    } else if (rec.status === "absent") {
      await withTenant(StaffAttendance, ctx).updateOne(
        { _id: rec._id },
        { $set: { status: "excused", note, markedById: ctx.userId } }
      );
      written++;
    }
  }
  return written;
}
leaveRouter.post(
  "/:id/decide",
  requirePermission("leave:approve"),
  validate({ params: objectIdParam, body: decideLeaveSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await load(req);
      if (doc.status !== "pending") {
        throw new AppError(
          "CONFLICT",
          "This request has already been decided.",
          409
        );
      }
      if (doc.requesterUserId.equals(ctx.userId)) {
        throw new AppError(
          "FORBIDDEN",
          "Someone else has to decide your own leave request.",
          403
        );
      }
      const body = req.body as DecideLeaveInput;
      await withTenant(LeaveRequest, ctx).updateOne(
        { _id: doc._id },
        {
          $set: {
            status: body.decision,
            decidedById: ctx.userId,
            decidedAt: new Date(),
            decisionNote: body.note,
          },
        }
      );
      const excusedDays =
        body.decision === "approved" ? await applyExcused(ctx, doc) : 0;
      await auditLogger.log(
        {
          ...audit(req),
          action: `leave.${body.decision === "approved" ? "approve" : "reject"}`,
          resource: "leave_request",
          resourceId: doc._id,
          before: { status: doc.status },
          after: { status: body.decision, note: body.note, excusedDays },
        },
        reqMeta(req)
      );
      res.json(ok({ status: body.decision, excusedDays }));
    } catch (err) {
      next(err);
    }
  }
);
