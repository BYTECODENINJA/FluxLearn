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
  enrollStudentSchema,
  updateEnrollmentSchema,
  listEnrollmentsQuery,
} from "@fluxlearn/validation/people";
import {
  Enrollment,
  Student,
  Section,
  AcademicYear,
  Class,
  type SectionDoc,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import type { TenantContext } from "../../types/context.js";
import { assertSeatAvailable } from "./_seats.js";

export const enrollmentsRouter: Router = Router();
enrollmentsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

// A section belongs to a class, and the class to one academic year. An
// enrollment's year must match, or the student would sit in a roster for a
// year they are not enrolled in.
async function assertSectionInYear(
  ctx: TenantContext,
  section: Pick<SectionDoc, "classId">,
  academicYearId: Types.ObjectId
): Promise<void> {
  const cls = await withTenant(Class, ctx).findById(section.classId.toString());
  if (!cls)
    throw new AppError("NOT_FOUND", "Class not found in this school.", 404);
  if (!cls.academicYearId.equals(academicYearId)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "That section belongs to a class in a different academic year.",
      400
    );
  }
}

enrollmentsRouter.get(
  "/",
  requirePermission("student:read"),
  validate({ query: listEnrollmentsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, academicYearId, sectionId, studentId } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          academicYearId?: string;
          sectionId?: string;
          studentId?: string;
        };
      const filter: Record<string, unknown> = {};
      if (academicYearId)
        filter.academicYearId = new Types.ObjectId(academicYearId);
      if (sectionId) filter.sectionId = new Types.ObjectId(sectionId);
      if (studentId) filter.studentId = new Types.ObjectId(studentId);
      const skip = (page - 1) * pageSize;
      const repo = withTenant(Enrollment, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize),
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

enrollmentsRouter.post(
  "/",
  requirePermission("student:create"),
  validate({ body: enrollStudentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        studentId: string;
        academicYearId: string;
        sectionId: string;
        rollNumber?: string;
      };
      const [student, section, year] = await Promise.all([
        withTenant(Student, ctx).findById(body.studentId),
        withTenant(Section, ctx).findById(body.sectionId),
        withTenant(AcademicYear, ctx).findById(body.academicYearId),
      ]);
      if (!student)
        throw new AppError(
          "NOT_FOUND",
          "Student not found in this school.",
          404
        );
      if (!section)
        throw new AppError(
          "NOT_FOUND",
          "Section not found in this school.",
          404
        );
      if (!year)
        throw new AppError("NOT_FOUND", "Academic year not found.", 404);
      await assertSectionInYear(ctx, section, year._id);

      // One enrollment per (student, year) — a unique index. An active one is
      // a duplicate; a withdrawn / transferred one is re-opened in place.
      const existing = await withTenant(Enrollment, ctx).findOne({
        studentId: student._id,
        academicYearId: year._id,
      });
      if (existing?.status === "active") {
        throw new AppError(
          "CONFLICT",
          "Student is already enrolled for this academic year.",
          409
        );
      }
      await assertSeatAvailable(ctx, section);

      if (existing) {
        const before = existing.toObject();
        await withTenant(Enrollment, ctx).updateOne(
          { _id: existing._id },
          {
            $set: {
              sectionId: section._id,
              rollNumber: body.rollNumber ?? null,
              status: "active",
              enrolledAt: new Date(),
              endedAt: null,
            },
          }
        );
        const reopened = await withTenant(Enrollment, ctx).findById(
          existing._id.toString()
        );
        await auditLogger.log(
          {
            schoolId: ctx.schoolId,
            actorId: ctx.userId,
            actorRoleAtTime: ctx.role,
            action: "enrollment.reactivate",
            resource: "enrollment",
            resourceId: existing._id,
            before,
            after: reopened?.toObject(),
          },
          meta(req)
        );
        res.status(201).json(ok(reopened?.toJSON()));
        return;
      }

      const created = await withTenant(Enrollment, ctx).create({
        studentId: student._id,
        academicYearId: year._id,
        sectionId: section._id,
        rollNumber: body.rollNumber ?? null,
        status: "active",
        enrolledAt: new Date(),
      });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "enrollment.create",
          resource: "enrollment",
          resourceId: created._id,
          after: {
            studentId: student._id,
            sectionId: section._id,
            academicYearId: year._id,
          },
        },
        meta(req)
      );
      res.status(201).json(ok(created.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

enrollmentsRouter.patch(
  "/:id",
  requirePermission("student:update"),
  validate({ params: objectIdParam, body: updateEnrollmentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Enrollment, ctx).findById(id.toString());
      if (!before)
        throw new AppError("NOT_FOUND", "Enrollment not found.", 404);

      const body = req.body as {
        sectionId?: string;
        rollNumber?: string;
        status?: string;
      };
      const update: Record<string, unknown> = { ...body };
      const reactivating =
        body.status === "active" && before.status !== "active";
      const moving =
        Boolean(body.sectionId) && !before.sectionId.equals(body.sectionId!);
      if (body.sectionId) {
        const section = await withTenant(Section, ctx).findById(body.sectionId);
        if (!section)
          throw new AppError(
            "NOT_FOUND",
            "Section not found in this school.",
            404
          );
        await assertSectionInYear(ctx, section, before.academicYearId);
        if (moving || reactivating) await assertSeatAvailable(ctx, section);
        update.sectionId = section._id;
      } else if (reactivating) {
        const section = await withTenant(Section, ctx).findById(
          before.sectionId.toString()
        );
        if (section) await assertSeatAvailable(ctx, section);
      }
      if (body.status && body.status !== "active") update.endedAt = new Date();
      if (body.status === "active") update.endedAt = null;

      await withTenant(Enrollment, ctx).updateOne(
        { _id: id },
        { $set: update }
      );
      const after = await withTenant(Enrollment, ctx).findById(id.toString());

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "enrollment.update",
          resource: "enrollment",
          resourceId: id,
          before: before.toObject(),
          after: after?.toObject(),
        },
        meta(req)
      );
      res.json(ok(after?.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);
