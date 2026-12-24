// Self-service for every signed-in school member (`:own` scope +
// sessions). Everything here is about the caller: their account, their
// linked people records (student / parent / teacher / staff), and the
// `:own` reads that go with them. Nothing accepts another user's id.
//
//   GET    /me/profile                 account + school + linked records
//   PATCH  /me/profile                 name, phone
//   POST   /me/password                change password (revokes other devices)
//   GET    /me/sessions                signed-in devices
//   DELETE /me/sessions/:id            sign one device out
//   POST   /me/sessions/revoke-others  sign every other device out
//   GET    /me/summary                 role-aware dashboard data
//   GET    /me/students                students I can follow (self + children)
//   GET    /me/sections                sections I teach / lead
//   GET    /me/staff-attendance        my attendance as an employee
//   GET    /me/payslips                my salary records
//   GET    /me/payslips/:id/payslip.pdf

import { Router, type Request, type Response } from "express";
import type { Types } from "mongoose";
import {
  AcademicYear,
  AttendanceRecord,
  FeeInvoice,
  RefreshToken,
  SalaryRecord,
  School,
  Section,
  StaffAttendance,
  Student,
  User,
  decryptIfPresent,
  encryptField,
} from "@fluxlearn/db";
import {
  changeMyPasswordSchema,
  dateRangeQuery,
  updateMyProfileSchema,
  type ChangeMyPasswordInput,
  type UpdateMyProfileInput,
} from "@fluxlearn/validation/me";
import { objectIdParam } from "@fluxlearn/validation/admin";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireAnyPermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { renderPayslip } from "../../services/pdf/documents.js";
import {
  linkedStudentIds,
  resolveMemberLinks,
  type MemberLinks,
} from "../../services/scopes/student_access.js";
import { resolveOwnSectionIds } from "../../services/scopes/teacher_scope.js";
import type { TenantContext } from "../../types/context.js";
import { hashPassword, verifyPassword } from "../../utils/argon.js";
import { COOKIE_REFRESH } from "../../utils/cookies.js";
import {
  dayRange,
  monthStartUtc,
  startOfDayUtc,
  yearToDateRange,
} from "../../utils/dates.js";
import { AppError, ok } from "../../utils/envelope.js";
import { hashRefreshToken } from "../../utils/jwt.js";
import { paramId, tenantId } from "../../utils/params.js";
import { currentEnrollments, enrichSections } from "../academics/_enrich.js";
import {
  attendanceSummaryFor,
  gradesFor,
} from "../student_records/_queries.js";

export const meRouter: Router = Router();
meRouter.use(requireAuth, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

function currentRefreshHash(req: Request): string | null {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const token = cookies?.[COOKIE_REFRESH];
  return token ? hashRefreshToken(token) : null;
}

// --- Account --------------------------------------------------------------
// Users are platform-level documents (not tenant-scoped); every query below
// is pinned to the caller's own _id.
meRouter.get("/profile", async (req, res, next) => {
  try {
    const ctx = req.ctx!;
    const user = await User.findById(ctx.userId).select("+passwordHash");
    if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
    const [school, links] = await Promise.all([
      ctx.schoolId ? School.findById(ctx.schoolId).select("name slug") : null,
      resolveMemberLinks(ctx),
    ]);
    res.json(
      ok({
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone ? decryptIfPresent(user.phone) : null,
        avatarUrl: user.avatarUrl ?? null,
        emailVerifiedAt: user.emailVerifiedAt,
        authProviders: user.authProviders,
        hasPassword: Boolean(user.passwordHash),
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        role: ctx.role,
        school: school
          ? { id: school._id.toString(), name: school.name }
          : null,
        links: {
          student: Boolean(links.studentId),
          parent: Boolean(links.parentId),
          teacher: Boolean(links.teacherId),
          staff: Boolean(links.staffId),
        },
      })
    );
  } catch (err) {
    next(err);
  }
});

meRouter.patch(
  "/profile",
  validate({ body: updateMyProfileSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as UpdateMyProfileInput;
      const before = await User.findById(ctx.userId).select(
        "firstName lastName"
      );
      if (!before) throw new AppError("NOT_FOUND", "User not found.", 404);
      const set: Record<string, unknown> = {};
      if (body.firstName !== undefined) set.firstName = body.firstName;
      if (body.lastName !== undefined) set.lastName = body.lastName;
      // `updateOne` does not run the encrypted path's setter, so encrypt here -
      // a plain string can't be cast to the EncryptedField subdocument.
      if (body.phone !== undefined)
        set.phone = body.phone === "" ? null : encryptField(body.phone);
      await User.updateOne(
        { _id: ctx.userId },
        { $set: { ...set, updatedBy: ctx.userId } }
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "user.profile.update",
          resource: "user",
          resourceId: ctx.userId,
          before: { firstName: before.firstName, lastName: before.lastName },
          // Phone is PII: record that it changed, never the value.
          after: {
            firstName: body.firstName ?? before.firstName,
            lastName: body.lastName ?? before.lastName,
            ...(body.phone !== undefined ? { phoneChanged: true } : {}),
          },
        },
        meta(req)
      );
      res.json(ok({ ok: true }));
    } catch (err) {
      next(err);
    }
  }
);

meRouter.post(
  "/password",
  validate({ body: changeMyPasswordSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as ChangeMyPasswordInput;
      const user = await User.findById(ctx.userId).select(
        "+passwordHash authProviders"
      );
      if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
      if (user.passwordHash) {
        if (
          !body.currentPassword ||
          !(await verifyPassword(user.passwordHash, body.currentPassword))
        ) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Current password is incorrect.",
            400
          );
        }
      }
      user.passwordHash = await hashPassword(body.newPassword);
      await user.save();
      const currentHash = currentRefreshHash(req);
      if (currentHash) {
        await RefreshToken.updateMany(
          {
            userId: ctx.userId,
            tokenHash: { $ne: currentHash },
            revokedAt: null,
          },
          { $set: { revokedAt: new Date() } }
        );
      }
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "auth.password.change",
          resource: "user",
          resourceId: ctx.userId,
        },
        meta(req)
      );
      res.json(ok({ ok: true }));
    } catch (err) {
      next(err);
    }
  }
);

meRouter.get("/summary", async (req, res, next) => {
  try {
    const ctx = req.ctx!;
    if (!ctx.schoolId)
      throw new AppError("TENANT_MISMATCH", "School context is required.", 403);
    const links = await resolveMemberLinks(ctx);
    const [school, linked] = await Promise.all([
      School.findById(ctx.schoolId).select("name currency locale"),
      linkedStudentIds(ctx, links),
    ]);
    const ids = [...(linked.self ? [linked.self] : []), ...linked.children];
    const students = ids.length
      ? await withTenant(Student, ctx).find({ _id: { $in: ids } })
      : [];
    const placements = await currentEnrollments(
      ctx,
      students.map((s) => s._id)
    );
    const children = await Promise.all(
      students.map(async (student) => {
        const [feeRows, attendance, grades] = await Promise.all([
          withTenant(FeeInvoice, ctx).find({
            studentId: student._id,
            status: { $in: ["pending", "partial"] },
          }),
          attendanceSummaryFor(
            ctx,
            student._id,
            monthStartUtc(new Date()),
            new Date()
          ),
          gradesFor(ctx, student._id),
        ]);
        const balance = feeRows.reduce(
          (sum, invoice) =>
            sum +
            invoice.totalAmount -
            invoice.amountPaid -
            invoice.amountWaived,
          0
        );
        const latest = grades[0];
        return {
          _id: student._id.toString(),
          name: `${student.firstName} ${student.lastName}`.trim(),
          admissionNumber: student.admissionNumber,
          placement: placements.get(student._id.toString()) ?? null,
          attendance: attendance.summary,
          latestExam: latest
            ? {
                examId: latest.exam._id,
                name: latest.exam.name,
                percentage: latest.subjects.length
                  ? latest.subjects.reduce((s, g) => s + g.percentage, 0) /
                    latest.subjects.length
                  : 0,
                letter: latest.subjects[0]?.letter ?? "",
                subjects: latest.subjects.length,
              }
            : null,
          fees: {
            due: balance,
            openInvoices: feeRows.length,
            nextDue: feeRows.sort(
              (a, b) => a.dueDate.getTime() - b.dueDate.getTime()
            )[0]
              ? {
                  invoiceId: feeRows[0]!._id.toString(),
                  dueDate: feeRows[0]!.dueDate,
                  remaining:
                    feeRows[0]!.totalAmount -
                    feeRows[0]!.amountPaid -
                    feeRows[0]!.amountWaived,
                  overdue: feeRows[0]!.dueDate < new Date(),
                }
              : null,
          },
        };
      })
    );
    res.json(
      ok({
        school: school
          ? {
              name: school.name,
              currency: school.currency,
              locale: school.locale,
            }
          : null,
        links: {
          student: Boolean(links.studentId),
          parent: Boolean(links.parentId),
          teacher: Boolean(links.teacherId),
          staff: Boolean(links.staffId),
        },
        student:
          children.find((x) => x._id === links.studentId?.toString()) ?? null,
        children: links.parentId
          ? children.filter((x) => x._id !== links.studentId?.toString())
          : null,
        teaching: null,
        employee: null,
      })
    );
  } catch (err) {
    next(err);
  }
});

meRouter.get("/sessions", async (req, res, next) => {
  try {
    const currentHash = currentRefreshHash(req);
    const sessions = await RefreshToken.find({
      userId: req.ctx!.userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select("_id ip userAgent createdAt updatedAt expiresAt tokenHash")
      .sort({ updatedAt: -1 });
    res.json(
      ok(
        sessions.map((s) => ({
          _id: s._id.toString(),
          ip: s.ip,
          userAgent: s.userAgent,
          createdAt: s.createdAt,
          lastUsedAt: s.updatedAt,
          expiresAt: s.expiresAt,
          current: s.tokenHash === currentHash,
        }))
      )
    );
  } catch (err) {
    next(err);
  }
});

meRouter.delete(
  "/sessions/:id",
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const id = paramId(req);
      const currentHash = currentRefreshHash(req);
      const session = await RefreshToken.findOne({
        _id: id,
        userId: req.ctx!.userId,
        revokedAt: null,
      });
      if (!session) throw new AppError("NOT_FOUND", "Session not found.", 404);
      if (session.tokenHash === currentHash)
        throw new AppError(
          "CONFLICT",
          "Use sign out to end the current session.",
          409
        );
      session.revokedAt = new Date();
      await session.save();
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);

meRouter.post("/sessions/revoke-others", async (req, res, next) => {
  try {
    const currentHash = currentRefreshHash(req);
    if (currentHash)
      await RefreshToken.updateMany(
        {
          userId: req.ctx!.userId,
          tokenHash: { $ne: currentHash },
          revokedAt: null,
        },
        { $set: { revokedAt: new Date() } }
      );
    res.json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
});

meRouter.get("/students", async (req, res, next) => {
  try {
    const ctx = req.ctx!;
    const links = await resolveMemberLinks(ctx);
    const ids = await linkedStudentIds(ctx, links);
    const studentIds = [...(ids.self ? [ids.self] : []), ...ids.children];
    const rows = studentIds.length
      ? await withTenant(Student, ctx).find({ _id: { $in: studentIds } })
      : [];
    const placements = await currentEnrollments(
      ctx,
      rows.map((s) => s._id)
    );
    res.json(
      ok(
        rows.map((s) => ({
          _id: s._id.toString(),
          name: `${s.firstName} ${s.lastName}`.trim(),
          firstName: s.firstName,
          lastName: s.lastName,
          admissionNumber: s.admissionNumber,
          relation: links.studentId?.equals(s._id) ? "self" : "child",
          placement: placements.get(s._id.toString()) ?? null,
        }))
      )
    );
  } catch (err) {
    next(err);
  }
});

meRouter.get("/sections", async (req, res, next) => {
  try {
    const ctx = req.ctx!;
    const ids = await resolveOwnSectionIds(ctx);
    const sections = ids.length
      ? await withTenant(Section, ctx).find({ _id: { $in: ids } })
      : [];
    res.json(ok(await enrichSections(ctx, sections)));
  } catch (err) {
    next(err);
  }
});

meRouter.get(
  "/staff-attendance",
  requireAnyPermission(
    "staff_attendance:read:own",
    "staff_attendance:read:all"
  ),
  validate({ query: dateRangeQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const links = await resolveMemberLinks(ctx);
      if (!links.staffId && !links.teacherId)
        throw new AppError("NOT_FOUND", "Employee record not found.", 404);
      const filter: Record<string, unknown> = {
        staffId: links.staffId,
        teacherId: links.teacherId,
      };
      const range = req.query as { from?: Date; to?: Date };
      if (range.from || range.to)
        filter.date = {
          ...(range.from ? { $gte: startOfDayUtc(range.from) } : {}),
          ...(range.to ? { $lte: startOfDayUtc(range.to) } : {}),
        };
      const rows = await withTenant(StaffAttendance, ctx)
        .find(filter)
        .sort({ date: -1 })
        .limit(365);
      res.json(ok(rows.map((r) => r.toJSON())));
    } catch (err) {
      next(err);
    }
  }
);

meRouter.get(
  "/payslips",
  requireAnyPermission("salary:read:own", "salary:read:all"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const links = await resolveMemberLinks(ctx);
      if (!links.staffId && !links.teacherId)
        throw new AppError("NOT_FOUND", "Employee record not found.", 404);
      const rows = await withTenant(SalaryRecord, ctx)
        .find({ teacherId: links.teacherId, staffId: links.staffId })
        .sort({ year: -1, month: -1 })
        .limit(100);
      res.json(ok(rows.map((r) => r.toJSON())));
    } catch (err) {
      next(err);
    }
  }
);

meRouter.get(
  "/payslips/:id/payslip.pdf",
  requireAnyPermission("salary:read:own", "salary:read:all"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const links = await resolveMemberLinks(ctx);
      const record = await withTenant(SalaryRecord, ctx).findById(
        paramId(req).toString()
      );
      if (
        !record ||
        !(
          record.staffId?.equals(links.staffId) ||
          record.teacherId?.equals(links.teacherId)
        )
      ) {
        throw new AppError("NOT_FOUND", "Payslip not found.", 404);
      }
      const pdf = await renderPayslip(ctx, record);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${pdf.filename}"`
      );
      res.send(pdf.buffer);
    } catch (err) {
      next(err);
    }
  }
);
