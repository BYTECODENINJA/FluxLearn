import { Router, type Request } from "express";
import { Types } from "mongoose";
import { paramId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createStudentSchema,
  updateStudentSchema,
  listStudentsQuery,
} from "@fluxlearn/validation/people";
import { Student, Enrollment, Section } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import { searchPattern } from "../../utils/regex.js";
import { withDecryptedPii, withListPii, piiDateInput } from "./_pil.js";
import { currentEnrollments } from "../academics/_enrich.js";
import { removeTenantMembership } from "../../repositories/membership.repo.js";
import type { TenantContext } from "../../types/context.js";
import type { StudentDoc } from "@fluxlearn/db";

// List rows carry the student's current class + section so the table can
// show where each one sits without a second request.
async function listRows(
  ctx: TenantContext,
  items: (Parameters<typeof withListPii>[0] & Pick<StudentDoc, "_id">)[]
): Promise<Record<string, unknown>[]> {
  const enrollments = await currentEnrollments(
    ctx,
    items.map((s) => s._id)
  );
  return items.map((s) => ({
    ...withListPii(s),
    enrollment: enrollments.get(s._id.toString()) ?? null,
  }));
}

export const studentsRouter: Router = Router();
studentsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

studentsRouter.get(
  "/",
  requirePermission("student:read"),
  validate({ query: listStudentsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, q, classId, sectionId, academicYearId } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          q?: string;
          classId?: string;
          sectionId?: string;
          academicYearId?: string;
        };
      const skip = (page - 1) * pageSize;

      const studentFilter: Record<string, unknown> = {};
      if (q) {
        const pattern = searchPattern(q);
        studentFilter.$or = [
          { firstName: pattern },
          { lastName: pattern },
          { admissionNumber: pattern },
        ];
      }

      // Class / section filters join through active enrollments.
      if (sectionId || classId) {
        const sectionIds = sectionId
          ? [new Types.ObjectId(sectionId)]
          : (
              await withTenant(Section, ctx).find({
                classId: new Types.ObjectId(classId),
              })
            ).map((sec) => sec._id);
        const enrollFilter: Record<string, unknown> = {
          sectionId: { $in: sectionIds },
          status: "active",
        };
        if (academicYearId)
          enrollFilter.academicYearId = new Types.ObjectId(academicYearId);
        const enrolls = await withTenant(Enrollment, ctx)
          .find(enrollFilter)
          .select("studentId");
        studentFilter._id = { $in: enrolls.map((e) => e.studentId) };
      }

      const repo = withTenant(Student, ctx);
      const [items, total] = await Promise.all([
        repo
          .find(studentFilter)
          .sort({ lastName: 1, firstName: 1 })
          .skip(skip)
          .limit(pageSize),
        repo.countDocuments(studentFilter),
      ]);
      res.json(
        ok(await listRows(ctx, items), {
          pagination: {
            page,
            pageSize,
            total,
            totalPages: Math.max(1, Math.ceil(total / pageSize)),
          },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

studentsRouter.get(
  "/:id",
  requirePermission("student:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const student = await withTenant(Student, ctx).findById(
        paramId(req).toString()
      );
      if (!student) throw new AppError("NOT_FOUND", "Student not found.", 404);
      res.json(ok(withDecryptedPii(student)));
    } catch (err) {
      next(err);
    }
  }
);

studentsRouter.post(
  "/",
  requirePermission("student:create"),
  validate({ body: createStudentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        admissionNumber: string;
        firstName: string;
        lastName: string;
        gender: "male" | "female" | "other" | "unspecified";
        phone?: string;
        dateOfBirth?: Date;
        address?: string;
        parentIds?: string[];
      };
      const created = await withTenant(Student, ctx).create({
        admissionNumber: body.admissionNumber,
        firstName: body.firstName,
        lastName: body.lastName,
        gender: body.gender,
        phone: (body.phone ?? null) as never,
        dateOfBirth: piiDateInput(body.dateOfBirth ?? null) as never,
        address: (body.address ?? null) as never,
        parentIds: (body.parentIds ?? []).map(
          (id) => new Types.ObjectId(id)
        ) as never,
      });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "student.create",
          resource: "student",
          resourceId: created._id,
          after: { admissionNumber: created.admissionNumber },
        },
        meta(req)
      );
      res.status(201).json(ok(withDecryptedPii(created)));
    } catch (err) {
      next(err);
    }
  }
);

studentsRouter.patch(
  "/:id",
  requirePermission("student:update"),
  validate({ params: objectIdParam, body: updateStudentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Student, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Student not found.", 404);

      const body = req.body as Record<string, unknown> & { dateOfBirth?: Date };
      const update: Record<string, unknown> = { ...body };
      if ("dateOfBirth" in body)
        update.dateOfBirth = piiDateInput(body.dateOfBirth ?? null);

      await withTenant(Student, ctx).updateOne({ _id: id }, { $set: update });
      const after = await withTenant(Student, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "student.update",
          resource: "student",
          resourceId: id,
          before: { admissionNumber: before.admissionNumber },
          after: { admissionNumber: after?.admissionNumber },
        },
        meta(req)
      );
      res.json(ok(after ? withDecryptedPii(after) : null));
    } catch (err) {
      next(err);
    }
  }
);

studentsRouter.delete(
  "/:id",
  requirePermission("student:delete"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Student, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Student not found.", 404);
      await withTenant(Student, ctx).softDelete({ _id: id });
      // A deleted student leaves every roster: close their open enrollments.
      await withTenant(Enrollment, ctx).updateMany(
        { studentId: id, status: "active" },
        { $set: { status: "withdrawn", endedAt: new Date() } }
      );
      // ...and loses their student sign-in at this school, as teachers,
      // parents and staff do.
      const accessRevoked = await removeTenantMembership(
        ctx,
        before.userId,
        "student"
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "student.delete",
          resource: "student",
          resourceId: id,
          before: { admissionNumber: before.admissionNumber },
          after: { accessRevoked },
        },
        meta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
