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
  createSectionSchema,
  updateSectionSchema,
  listSectionsQuery,
} from "@fluxlearn/validation/academics";
import { Section, Class, Teacher, Enrollment } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import { enrichSections } from "./_enrich.js";

export const sectionsRouter: Router = Router();
sectionsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

sectionsRouter.get(
  "/",
  requirePermission("section:read"),
  validate({ query: listSectionsQuery }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, classId } = req.query as unknown as {
        page: number;
        pageSize: number;
        classId?: string;
      };
      const skip = (page - 1) * pageSize;
      const filter = classId ? { classId: new Types.ObjectId(classId) } : {};
      const repo = withTenant(Section, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ name: 1 }).skip(skip).limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(
        ok(await enrichSections(ctx, items), {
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

sectionsRouter.get(
  "/:id",
  requirePermission("section:read"),
  validate({ params: objectIdParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const section = await withTenant(Section, ctx).findById(
        paramId(req).toString()
      );
      if (!section) throw new AppError("NOT_FOUND", "Section not found.", 404);
      const [enriched] = await enrichSections(ctx, [section]);
      res.json(ok(enriched));
    } catch (err) {
      next(err);
    }
  }
);

sectionsRouter.post(
  "/",
  requirePermission("section:create"),
  validate({ body: createSectionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        classId: string;
        name: string;
        capacity: number;
        teacherId?: string;
      };
      const cls = await withTenant(Class, ctx).findById(body.classId);
      if (!cls) throw new AppError("NOT_FOUND", "Class not found.", 404);
      if (body.teacherId) {
        const t = await withTenant(Teacher, ctx).findById(body.teacherId);
        if (!t)
          throw new AppError(
            "NOT_FOUND",
            "Teacher not found in this school.",
            404
          );
      }
      const created = await withTenant(Section, ctx).create({
        classId: new Types.ObjectId(body.classId),
        name: body.name,
        capacity: body.capacity,
        teacherId: body.teacherId ? new Types.ObjectId(body.teacherId) : null,
      });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "section.create",
          resource: "section",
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

sectionsRouter.patch(
  "/:id",
  requirePermission("section:update"),
  validate({ params: objectIdParam, body: updateSectionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Section, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Section not found.", 404);
      const body = req.body as { classId?: string; teacherId?: string | null };
      if (body.classId) {
        const cls = await withTenant(Class, ctx).findById(body.classId);
        if (!cls) throw new AppError("NOT_FOUND", "Class not found.", 404);
      }
      if (body.teacherId) {
        const t = await withTenant(Teacher, ctx).findById(body.teacherId);
        if (!t)
          throw new AppError(
            "NOT_FOUND",
            "Teacher not found in this school.",
            404
          );
      }
      await withTenant(Section, ctx).updateOne(
        { _id: id },
        { $set: req.body as Record<string, unknown> }
      );
      const after = await withTenant(Section, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "section.update",
          resource: "section",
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

sectionsRouter.delete(
  "/:id",
  requirePermission("section:delete"),
  validate({ params: objectIdParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Section, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Section not found.", 404);
      const enrolled = await withTenant(Enrollment, ctx).countDocuments({
        sectionId: id,
        status: "active",
      });
      if (enrolled > 0) {
        throw new AppError(
          "CONFLICT",
          `${enrolled} student${enrolled === 1 ? " is" : "s are"} enrolled in this section. Move or withdraw them first.`,
          409
        );
      }
      await withTenant(Section, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "section.delete",
          resource: "section",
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
