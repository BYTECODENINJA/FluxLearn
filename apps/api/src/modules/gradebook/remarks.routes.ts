import { Router, type Request } from "express";
import { Types } from "mongoose";
import { paramId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
  requireAnyPermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createRemarkSchema,
  listRemarksQuery,
} from "@fluxlearn/validation/gradebook";
import { Remark } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";
import { ownSectionStudentIds } from "../../services/scopes/student_access.js";

export const remarksRouter: Router = Router();
remarksRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

remarksRouter.get(
  "/",
  requireAnyPermission("remark:read:all", "remark:read:own_classes"),
  validate({ query: listRemarksQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, studentId, examId, sectionId } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          studentId?: string;
          examId?: string;
          sectionId?: string;
        };
      const filter: Record<string, unknown> = {};
      if (studentId) filter.studentId = new Types.ObjectId(studentId);
      if (examId) filter.examId = new Types.ObjectId(examId);
      if (sectionId) filter.sectionId = new Types.ObjectId(sectionId);
      // `remark:read:own_classes` (teachers): only remarks about students in
      // their own sections, plus anything they wrote themselves.
      if (!ctx.permissions.has("remark:read:all")) {
        const own = await ownSectionStudentIds(ctx);
        filter.$or = [{ studentId: { $in: own } }, { authorId: ctx.userId }];
      }
      const skip = (page - 1) * pageSize;
      const repo = withTenant(Remark, ctx);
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

remarksRouter.post(
  "/",
  requirePermission("remark:create"),
  validate({ body: createRemarkSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        studentId: string;
        type: "behavior" | "academic" | "attendance" | "general";
        visibility: "private" | "parent" | "public";
        body: string;
        examId?: string;
        sectionId?: string;
      };
      // Teachers may only write remarks about students they teach.
      if (!ctx.permissions.has("remark:read:all")) {
        const own = await ownSectionStudentIds(ctx);
        if (!own.some((id) => id.equals(body.studentId))) {
          throw new AppError(
            "FORBIDDEN",
            "This student is not in one of your sections.",
            403
          );
        }
      }
      const created = await withTenant(Remark, ctx).create({
        studentId: new Types.ObjectId(body.studentId),
        type: body.type,
        visibility: body.visibility,
        body: body.body,
        examId: body.examId ? new Types.ObjectId(body.examId) : null,
        sectionId: body.sectionId ? new Types.ObjectId(body.sectionId) : null,
        authorId: ctx.userId,
        authorRoleAtTime: ctx.role,
      });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "remark.create",
          resource: "remark",
          resourceId: created._id,
          after: {
            studentId: body.studentId,
            type: body.type,
            visibility: body.visibility,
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

remarksRouter.delete(
  "/:id",
  requirePermission("remark:create"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Remark, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Remark not found.", 404);
      // Authors can delete their own remarks; admins can delete any.
      const isAuthor = before.authorId.equals(ctx.userId);
      const isAdmin = ctx.permissions.has("school:update:tenant" as never);
      if (!isAuthor && !isAdmin) {
        throw new AppError(
          "FORBIDDEN",
          "Only the author or a school admin can delete this remark.",
          403
        );
      }
      await withTenant(Remark, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "remark.delete",
          resource: "remark",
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
