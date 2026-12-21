import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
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
  createSubjectSchema,
  updateSubjectSchema,
  listSubjectsQuery,
} from "@fluxlearn/validation/academics";
import { Class, Subject, Teacher } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import { searchPattern } from "../../utils/regex.js";

export const subjectsRouter: Router = Router();
subjectsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

subjectsRouter.get(
  "/",
  requirePermission("subject:read"),
  validate({ query: listSubjectsQuery }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, q } = req.query as unknown as {
        page: number;
        pageSize: number;
        q?: string;
      };
      const skip = (page - 1) * pageSize;
      const filter = q
        ? { $or: [{ name: searchPattern(q) }, { code: searchPattern(q) }] }
        : {};
      const repo = withTenant(Subject, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ name: 1 }).skip(skip).limit(pageSize),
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

subjectsRouter.post(
  "/",
  requirePermission("subject:create"),
  validate({ body: createSubjectSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const created = await withTenant(Subject, ctx).create(req.body as object);
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "subject.create",
          resource: "subject",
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

subjectsRouter.patch(
  "/:id",
  requirePermission("subject:update"),
  validate({ params: objectIdParam, body: updateSubjectSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Subject, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Subject not found.", 404);
      await withTenant(Subject, ctx).updateOne(
        { _id: id },
        { $set: req.body as Record<string, unknown> }
      );
      const after = await withTenant(Subject, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "subject.update",
          resource: "subject",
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

subjectsRouter.delete(
  "/:id",
  requirePermission("subject:delete"),
  validate({ params: objectIdParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Subject, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Subject not found.", 404);
      await withTenant(Subject, ctx).softDelete({ _id: id });
      // Drop the dangling reference from classes and teachers that listed it.
      await Promise.all([
        withTenant(Class, ctx).updateMany(
          { subjectIds: id },
          { $pull: { subjectIds: id } }
        ),
        withTenant(Teacher, ctx).updateMany(
          { subjectIds: id },
          { $pull: { subjectIds: id } }
        ),
      ]);
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "subject.delete",
          resource: "subject",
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
