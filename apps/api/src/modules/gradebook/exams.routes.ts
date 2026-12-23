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
  createExamSchema,
  updateExamSchema,
  listExamsQuery,
  type UpdateExamInput,
} from "@fluxlearn/validation/gradebook";
import { Exam, Grade, Remark } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";

export const examsRouter: Router = Router();
examsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

examsRouter.get(
  "/",
  requirePermission("exam:read"),
  validate({ query: listExamsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, academicYearId } = req.query as unknown as {
        page: number;
        pageSize: number;
        academicYearId?: string;
      };
      const filter = academicYearId
        ? { academicYearId: new Types.ObjectId(academicYearId) }
        : {};
      const skip = (page - 1) * pageSize;
      const repo = withTenant(Exam, ctx);
      const [items, total] = await Promise.all([
        repo.find(filter).sort({ startDate: -1 }).skip(skip).limit(pageSize),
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

examsRouter.post(
  "/",
  requirePermission("exam:create"),
  validate({ body: createExamSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const created = await withTenant(Exam, ctx).create(req.body as object);
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "exam.create",
          resource: "exam",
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

examsRouter.patch(
  "/:id",
  requirePermission("exam:update"),
  validate({ params: objectIdParam, body: updateExamSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Exam, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Exam not found.", 404);
      const body = req.body as UpdateExamInput;
      // The schema checks a PATCH that sends both dates; a single date is
      // checked against the one already stored.
      const startDate = body.startDate ?? before.startDate;
      const endDate = body.endDate ?? before.endDate;
      if (endDate < startDate) {
        throw new AppError(
          "VALIDATION_ERROR",
          "The exam can't end before it starts.",
          400,
          {
            formErrors: [],
            fieldErrors: { endDate: ["endDate must be >= startDate"] },
          }
        );
      }
      await withTenant(Exam, ctx).updateOne({ _id: id }, { $set: body });
      const after = await withTenant(Exam, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "exam.update",
          resource: "exam",
          resourceId: id,
          before: before.toObject(),
          after: after!.toObject(),
        },
        meta(req)
      );
      res.json(ok(after!.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /exams/:id - soft-deletes the exam and every mark entered for it.
// Remarks that referenced the exam keep their text but lose the link.
examsRouter.delete(
  "/:id",
  requirePermission("exam:delete"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Exam, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Exam not found.", 404);
      const now = new Date();
      const grades = await withTenant(Grade, ctx).updateMany(
        { examId: id },
        { $set: { deletedAt: now } }
      );
      await withTenant(Remark, ctx).updateMany(
        { examId: id },
        { $set: { examId: null } }
      );
      await withTenant(Exam, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "exam.delete",
          resource: "exam",
          resourceId: id,
          before: before.toObject(),
          after: { gradesDeleted: grades.modifiedCount },
        },
        meta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
