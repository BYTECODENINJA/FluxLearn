import { Router, type Request } from "express";
import { Types } from "mongoose";
import { paramId, tenantId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createTeacherSchema,
  updateTeacherSchema,
  listTeachersQuery,
} from "@fluxlearn/validation/people";
import {
  Teacher,
  User,
  UserRole,
  Role,
  Class,
  Section,
  Subject,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { hashPassword } from "../../utils/argon.js";
import { ok, AppError } from "../../utils/envelope.js";
import { searchPattern } from "../../utils/regex.js";
import { employeeRecords, teacherTeaching } from "./_overview.js";
import { withDecryptedPii, withListPii, piiDateInput } from "./_pil.js";
import { sendAccountInvite } from "../../services/rbac/account_invite.js";
import { randomBytes } from "node:crypto";
import { teacherAssignments } from "../academics/_enrich.js";
import { removeTenantMembership } from "../../repositories/membership.repo.js";
import { assertEmployeeIdFree, withAccountRollback } from "./_employee.js";
import type { TenantContext } from "../../types/context.js";

async function assertSubjects(
  ctx: TenantContext,
  subjectIds: string[] | undefined
): Promise<void> {
  if (!subjectIds || subjectIds.length === 0) return;
  const ids = Array.from(new Set(subjectIds));
  const found = await withTenant(Subject, ctx).countDocuments({
    _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
  });
  if (found !== ids.length)
    throw new AppError("NOT_FOUND", "Subject not found.", 404);
}

export const teachersRouter: Router = Router();
teachersRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

teachersRouter.get(
  "/",
  requirePermission("teacher:read"),
  validate({ query: listTeachersQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, q } = req.query as unknown as {
        page: number;
        pageSize: number;
        q?: string;
      };
      const skip = (page - 1) * pageSize;
      const filter = q
        ? {
            $or: [
              { firstName: searchPattern(q) },
              { lastName: searchPattern(q) },
              { employeeId: searchPattern(q) },
            ],
          }
        : {};
      const repo = withTenant(Teacher, ctx);
      const [items, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ lastName: 1, firstName: 1 })
          .skip(skip)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      const assignments = await teacherAssignments(
        ctx,
        items.map((t) => t._id)
      );
      res.json(
        ok(
          items.map((t) => ({
            ...withListPii(t),
            assignments: assignments.get(t._id.toString()) ?? {
              classes: [],
              sections: [],
            },
          })),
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

teachersRouter.get(
  "/:id",
  requirePermission("teacher:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const teacher = await withTenant(Teacher, ctx).findById(
        paramId(req).toString()
      );
      if (!teacher) throw new AppError("NOT_FOUND", "Teacher not found.", 404);
      res.json(ok(withDecryptedPii(teacher)));
    } catch (err) {
      next(err);
    }
  }
);

// GET /teachers/:id/overview — profile page: teaching load, attendance, pay.
teachersRouter.get(
  "/:id/overview",
  requirePermission("teacher:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const teacher = await withTenant(Teacher, ctx).findById(
        paramId(req).toString()
      );
      if (!teacher) throw new AppError("NOT_FOUND", "Teacher not found.", 404);
      const [teaching, records] = await Promise.all([
        teacherTeaching(ctx, teacher._id, teacher.subjectIds),
        employeeRecords(ctx, { teacherId: teacher._id }),
      ]);
      res.json(ok({ ...teaching, ...records }));
    } catch (err) {
      next(err);
    }
  }
);

teachersRouter.post(
  "/",
  requirePermission("teacher:create"),
  validate({ body: createTeacherSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        employeeId: string;
        firstName: string;
        lastName: string;
        email: string;
        phone?: string;
        dateOfBirth?: Date;
        address?: string;
        qualification?: string;
        subjectIds?: string[];
        joinedAt?: Date;
      };

      await assertSubjects(ctx, body.subjectIds);
      // Check the employee ID before creating the sign-in account, so a
      // duplicate can't leave an orphan user + role behind.
      await assertEmployeeIdFree(Teacher, ctx, body.employeeId);

      // Create a backing User account; a "set password" email is sent.
      const existingUser = await User.findOne({
        email: body.email.toLowerCase(),
      });
      if (existingUser)
        throw new AppError(
          "CONFLICT",
          "A user with this email already exists.",
          409
        );

      const tempPassword = randomBytes(24).toString("base64url");
      const user = await User.create({
        email: body.email.toLowerCase(),
        passwordHash: await hashPassword(tempPassword),
        firstName: body.firstName,
        lastName: body.lastName,
        isActive: true,
        isPlatformUser: false,
        emailVerifiedAt: null,
      });

      const teacherRole = await Role.findOne({
        key: "teacher",
        schoolId: ctx.schoolId,
      });
      if (!teacherRole)
        throw new AppError(
          "INTERNAL_ERROR",
          "teacher role missing for this school",
          500
        );
      await UserRole.create({
        userId: user._id,
        roleId: teacherRole._id,
        schoolId: ctx.schoolId,
      });

      // A concurrent create can still win the unique (schoolId, employeeId)
      // index; undo the account so nothing is left half-made.
      const created = await withAccountRollback(user._id, () =>
        withTenant(Teacher, ctx).create({
          userId: user._id,
          employeeId: body.employeeId,
          firstName: body.firstName,
          lastName: body.lastName,
          phone: (body.phone ?? null) as never,
          dateOfBirth: piiDateInput(body.dateOfBirth ?? null) as never,
          address: (body.address ?? null) as never,
          qualification: body.qualification ?? "",
          subjectIds: (body.subjectIds ?? []).map(
            (id) => new Types.ObjectId(id)
          ) as never,
          joinedAt: body.joinedAt ?? null,
        })
      );

      // Email a set-password link. Best-effort: the teacher is saved, so an
      // email outage must not turn this into a 500 (a retry would then say
      // "already exists"). They can still use "Forgot password".
      const invited = await sendAccountInvite({
        user,
        roleLabel: "a teacher",
        schoolId: tenantId(ctx),
      });

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "teacher.create",
          resource: "teacher",
          resourceId: created._id,
          after: {
            employeeId: created.employeeId,
            userId: user._id.toString(),
          },
          metadata: { inviteEmail: invited ? "sent" : "failed" },
        },
        meta(req)
      );

      res.status(201).json(ok(withDecryptedPii(created)));
    } catch (err) {
      next(err);
    }
  }
);

teachersRouter.patch(
  "/:id",
  requirePermission("teacher:update"),
  validate({ params: objectIdParam, body: updateTeacherSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Teacher, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Teacher not found.", 404);

      const body = req.body as Record<string, unknown> & {
        phone?: string;
        dateOfBirth?: Date;
        address?: string;
      };
      await assertSubjects(ctx, body.subjectIds as string[] | undefined);
      const update: Record<string, unknown> = { ...body };
      if ("dateOfBirth" in body)
        update.dateOfBirth = piiDateInput(body.dateOfBirth ?? null);

      await withTenant(Teacher, ctx).updateOne({ _id: id }, { $set: update });
      const after = await withTenant(Teacher, ctx).findById(id.toString());

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "teacher.update",
          resource: "teacher",
          resourceId: id,
          before: { employeeId: before.employeeId },
          after: { employeeId: after?.employeeId },
        },
        meta(req)
      );
      res.json(ok(after ? withDecryptedPii(after) : null));
    } catch (err) {
      next(err);
    }
  }
);

teachersRouter.delete(
  "/:id",
  requirePermission("teacher:delete"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Teacher, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Teacher not found.", 404);
      await withTenant(Teacher, ctx).softDelete({ _id: id });
      // Free the classes and sections they led, and end their sign-in access.
      const [classes, sections] = await Promise.all([
        withTenant(Class, ctx).updateMany(
          { classTeacherId: id },
          { $set: { classTeacherId: null } }
        ),
        withTenant(Section, ctx).updateMany(
          { teacherId: id },
          { $set: { teacherId: null } }
        ),
      ]);
      const accessRevoked = await removeTenantMembership(
        ctx,
        before.userId,
        "teacher"
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "teacher.delete",
          resource: "teacher",
          resourceId: id,
          before: { employeeId: before.employeeId },
          after: {
            unassignedClasses: classes.modifiedCount,
            unassignedSections: sections.modifiedCount,
            accessRevoked,
          },
        },
        meta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
