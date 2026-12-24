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
  createFeeStructureSchema,
  updateFeeStructureSchema,
  listFeeStructuresQuery,
} from "@fluxlearn/validation/finance";
import { FeeStructure } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { ok, AppError } from "../../utils/envelope.js";

export const feeStructuresRouter: Router = Router();
feeStructuresRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

feeStructuresRouter.get(
  "/",
  requirePermission("fee_structure:read"),
  validate({ query: listFeeStructuresQuery }),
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
      const repo = withTenant(FeeStructure, ctx);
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

feeStructuresRouter.post(
  "/",
  requirePermission("fee_structure:create"),
  validate({ body: createFeeStructureSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      // Repository .create() can't fire pre-save hooks (it goes through Model.create),
      // so we instantiate + save to make totalAmount sync work.
      const body = req.body as Record<string, unknown>;
      const doc = new FeeStructure({
        ...body,
        schoolId: ctx.schoolId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
      });
      await doc.save();
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee_structure.create",
          resource: "fee_structure",
          resourceId: doc._id,
          after: doc.toObject(),
        },
        meta(req)
      );
      res.status(201).json(ok(doc.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

feeStructuresRouter.patch(
  "/:id",
  requirePermission("fee_structure:update"),
  validate({ params: objectIdParam, body: updateFeeStructureSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const doc = await FeeStructure.findOne({
        _id: id,
        schoolId: ctx.schoolId,
        deletedAt: null,
      });
      if (!doc)
        throw new AppError("NOT_FOUND", "Fee structure not found.", 404);
      const before = doc.toObject();
      Object.assign(doc, req.body as Record<string, unknown>);
      doc.updatedBy = ctx.userId;
      await doc.save();
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "fee_structure.update",
          resource: "fee_structure",
          resourceId: id,
          before,
          after: doc.toObject(),
        },
        meta(req)
      );
      res.json(ok(doc.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);
