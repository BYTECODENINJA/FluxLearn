import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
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
  createClassSchema,
  updateClassSchema,
  assignClassTeacherSchema,
  listClassesQuery,
} from "@fluxlearn/validation/academics";
import { AcademicYear, Class, Section, Subject, Teacher } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import type { TenantContext } from "../../types/context.js";
import { enrichClasses } from "./_enrich.js";

export const classesRouter: Router = Router();
classesRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

// Every id a class points at must belong to the caller's school.
async function assertClassRefs(
  ctx: TenantContext,
  refs: {
    academicYearId?: string;
    classTeacherId?: string | null;
    subjectIds?: string[];
  }
): Promise<void> {
  if (refs.academicYearId) {
    const year = await withTenant(AcademicYear, ctx).findById(
      refs.academicYearId
    );
    if (!year) throw new AppError("NOT_FOUND", "Academic year not found.", 404);
  }
  if (refs.classTeacherId) {
    const teacher = await withTenant(Teacher, ctx).findById(
      refs.classTeacherId
    );
    if (!teacher)
      throw new AppError("NOT_FOUND", "Teacher not found in this school.", 404);
  }
  if (refs.subjectIds && refs.subjectIds.length > 0) {
    const ids = Array.from(new Set(refs.subjectIds));
    const found = await withTenant(Subject, ctx).countDocuments({
      _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
    });
    if (found !== ids.length)
      throw new AppError("NOT_FOUND", "Subject not found.", 404);
  }
}

classesRouter.get(
  "/",
  requirePermission("class:read"),
  validate({ query: listClassesQuery }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, academicYearId } = req.query as unknown as {
        page: number;
        pageSize: number;
        academicYearId?: string;
      };
      const skip = (page - 1) * pageSize;
      const filter = academicYearId
        ? { academicYearId: new Types.ObjectId(academicYearId) }
        : {};
      const repo = withTenant(Class, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ name: 1 }).skip(skip).limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(
        ok(await enrichClasses(ctx, items), {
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

classesRouter.get(
  "/:id",
  requirePermission("class:read"),
  validate({ params: objectIdParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const cls = await withTenant(Class, ctx).findById(
        paramId(req).toString()
      );
      if (!cls) throw new AppError("NOT_FOUND", "Class not found.", 404);
      const [enriched] = await enrichClasses(ctx, [cls]);
      res.json(ok(enriched));
    } catch (err) {
      next(err);
    }
  }
);

classesRouter.post(
  "/",
  requirePermission("class:create"),
  validate({ body: createClassSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        academicYearId: string;
        classTeacherId?: string;
        subjectIds?: string[];
      };
      await assertClassRefs(ctx, body);
      const created = await withTenant(Class, ctx).create(req.body as object);
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "class.create",
          resource: "class",
          resourceId: created._id,
          after: created.toObject(),
        },
        meta(req)
      );
      res.status(201).json(ok(created.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

classesRouter.patch(
  "/:id",
  requirePermission("class:update"),
  validate({ params: objectIdParam, body: updateClassSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Class, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Class not found.", 404);
      const body = req.body as {
        academicYearId?: string;
        classTeacherId?: string | null;
        subjectIds?: string[];
      };
      await assertClassRefs(ctx, body);
      await withTenant(Class, ctx).updateOne(
        { _id: id },
        { $set: req.body as Record<string, unknown> }
      );
      const after = await withTenant(Class, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "class.update",
          resource: "class",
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

classesRouter.post(
  "/:id/assign-teacher",
  requirePermission("class:assign_teacher"),
  validate({ params: objectIdParam, body: assignClassTeacherSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const { teacherId } = req.body as { teacherId: string };
      const teacher = await withTenant(Teacher, ctx).findById(teacherId);
      if (!teacher)
        throw new AppError(
          "NOT_FOUND",
          "Teacher not found in this school.",
          404
        );
      const before = await withTenant(Class, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Class not found.", 404);
      await withTenant(Class, ctx).updateOne(
        { _id: id },
        { $set: { classTeacherId: teacher._id } }
      );
      const after = await withTenant(Class, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "class.assign_teacher",
          resource: "class",
          resourceId: id,
          before: { classTeacherId: before.classTeacherId },
          after: { classTeacherId: teacher._id },
        },
        meta(req)
      );
      res.json(ok(after?.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

classesRouter.delete(
  "/:id",
  requirePermission("class:delete"),
  validate({ params: objectIdParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Class, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Class not found.", 404);
      const sections = await withTenant(Section, ctx).countDocuments({
        classId: id,
      });
      if (sections > 0) {
        throw new AppError(
          "CONFLICT",
          `This class still has ${sections} section${sections === 1 ? "" : "s"}. Delete them first.`,
          409
        );
      }
      await withTenant(Class, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "class.delete",
          resource: "class",
          resourceId: id,
          before: before.toObject(),
        },
        meta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
