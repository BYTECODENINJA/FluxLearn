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
  createAcademicYearSchema,
  updateAcademicYearSchema,
  listAcademicYearsQuery,
} from "@fluxlearn/validation/academics";
import { AcademicYear, Class } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";

export const academicYearsRouter: Router = Router();
academicYearsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

academicYearsRouter.get(
  "/",
  requirePermission("academic_year:read"),
  validate({ query: listAcademicYearsQuery }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize } = req.query as unknown as {
        page: number;
        pageSize: number;
      };
      const skip = (page - 1) * pageSize;
      const repo = withTenant(AcademicYear, ctx);
      const [items, total] = await Promise.all([
        repo.find().sort({ startDate: -1 }).skip(skip).limit(pageSize),
        repo.countDocuments(),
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

academicYearsRouter.post(
  "/",
  requirePermission("academic_year:create"),
  validate({ body: createAcademicYearSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        name: string;
        startDate: Date;
        endDate: Date;
        isCurrent: boolean;
      };
      if (body.isCurrent) {
        await AcademicYear.updateMany(
          { schoolId: ctx.schoolId },
          { $set: { isCurrent: false, updatedBy: ctx.userId } }
        );
      }
      const created = await withTenant(AcademicYear, ctx).create(body);
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "academic_year.create",
          resource: "academic_year",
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

academicYearsRouter.patch(
  "/:id",
  requirePermission("academic_year:update"),
  validate({ params: objectIdParam, body: updateAcademicYearSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(AcademicYear, ctx).findById(
        id.toString()
      );
      if (!before)
        throw new AppError("NOT_FOUND", "Academic year not found.", 404);

      const update = req.body as Partial<{
        name: string;
        startDate: Date;
        endDate: Date;
        isCurrent: boolean;
      }>;
      // Same rule as create (end after start), against the stored date when
      // the PATCH changes only one of them.
      const startDate = update.startDate ?? before.startDate;
      const endDate = update.endDate ?? before.endDate;
      if (endDate <= startDate) {
        throw new AppError(
          "VALIDATION_ERROR",
          "The year must end after it starts.",
          400,
          {
            formErrors: [],
            fieldErrors: { endDate: ["endDate must be after startDate"] },
          }
        );
      }
      if (update.isCurrent) {
        await AcademicYear.updateMany(
          { schoolId: ctx.schoolId, _id: { $ne: id } },
          { $set: { isCurrent: false, updatedBy: ctx.userId } }
        );
      }
      await withTenant(AcademicYear, ctx).updateOne(
        { _id: id },
        { $set: update }
      );
      const after = await withTenant(AcademicYear, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "academic_year.update",
          resource: "academic_year",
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

academicYearsRouter.delete(
  "/:id",
  requirePermission("academic_year:delete"),
  validate({ params: objectIdParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(AcademicYear, ctx).findById(
        id.toString()
      );
      if (!before)
        throw new AppError("NOT_FOUND", "Academic year not found.", 404);
      const classes = await withTenant(Class, ctx).countDocuments({
        academicYearId: id,
      });
      if (classes > 0) {
        throw new AppError(
          "CONFLICT",
          `${classes} class${classes === 1 ? " uses" : "es use"} this academic year. Delete or move them first.`,
          409
        );
      }
      await withTenant(AcademicYear, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "academic_year.delete",
          resource: "academic_year",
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
