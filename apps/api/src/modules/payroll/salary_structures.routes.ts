import { Router, type Request } from "express";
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
  createSalaryStructureSchema,
  updateSalaryStructureSchema,
  listSalaryStructuresQuery,
} from "@fluxlearn/validation/payroll";
import { SalaryStructure } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";

export const salaryStructuresRouter: Router = Router();
salaryStructuresRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

salaryStructuresRouter.get(
  "/",
  requirePermission("salary_structure:read"),
  validate({ query: listSalaryStructuresQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize } = req.query as unknown as {
        page: number;
        pageSize: number;
      };
      const skip = (page - 1) * pageSize;
      const repo = withTenant(SalaryStructure, ctx);
      const [items, total] = await Promise.all([
        repo.find().sort({ name: 1 }).skip(skip).limit(pageSize),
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

salaryStructuresRouter.post(
  "/",
  requirePermission("salary_structure:create"),
  validate({ body: createSalaryStructureSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const created = await withTenant(SalaryStructure, ctx).create(
        req.body as object
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "salary_structure.create",
          resource: "salary_structure",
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

salaryStructuresRouter.patch(
  "/:id",
  requirePermission("salary_structure:update"),
  validate({ params: objectIdParam, body: updateSalaryStructureSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(SalaryStructure, ctx).findById(
        id.toString()
      );
      if (!before)
        throw new AppError("NOT_FOUND", "Salary structure not found.", 404);
      await withTenant(SalaryStructure, ctx).updateOne(
        { _id: id },
        { $set: req.body as Record<string, unknown> }
      );
      const after = await withTenant(SalaryStructure, ctx).findById(
        id.toString()
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "salary_structure.update",
          resource: "salary_structure",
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
