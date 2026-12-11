import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireSuperAdmin,
} from "../../middleware/permission.js";
import {
  generalRateLimit,
  superAdminRateLimit,
} from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { paginationQuery, objectId } from "@fluxlearn/validation/common";
import { AuditLog } from "@fluxlearn/db";
import { ok } from "../../utils/envelope.js";
import { inclusiveDayFilter } from "../../utils/dates.js";
import { prefixPattern } from "../../utils/regex.js";

const filterQuery = paginationQuery.extend({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  actorId: objectId.optional(),
  action: z.string().trim().max(80).optional(),
});

// --- Tenant audit logs ------------------------------------------------------
export const auditLogsRouter: Router = Router();
auditLogsRouter.use(requireAuth, generalRateLimit);

auditLogsRouter.get(
  "/",
  requirePermission("audit_log:read:tenant"),
  validate({ query: filterQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, from, to, actorId, action } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          from?: Date;
          to?: Date;
          actorId?: string;
          action?: string;
        };
      const filter: Record<string, unknown> = { schoolId: ctx.schoolId };
      const createdAt = inclusiveDayFilter(from, to);
      if (createdAt) filter.createdAt = createdAt;
      if (actorId) filter.actorId = new Types.ObjectId(actorId);
      if (action) filter.action = prefixPattern(action);
      const skip = (page - 1) * pageSize;
      const [items, total] = await Promise.all([
        AuditLog.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(pageSize),
        AuditLog.countDocuments(filter),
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

// --- Platform audit logs (super admin only) ---------------------------------
export const platformAuditLogsRouter: Router = Router();
platformAuditLogsRouter.use(
  requireAuth,
  requireSuperAdmin,
  superAdminRateLimit
);

platformAuditLogsRouter.get(
  "/",
  requirePermission("audit_log:read:all"),
  validate({ query: filterQuery }),
  async (req, res, next) => {
    try {
      const { page, pageSize, from, to, actorId, action } =
        req.query as unknown as {
          page: number;
          pageSize: number;
          from?: Date;
          to?: Date;
          actorId?: string;
          action?: string;
        };
      const filter: Record<string, unknown> = {};
      const createdAt = inclusiveDayFilter(from, to);
      if (createdAt) filter.createdAt = createdAt;
      if (actorId) filter.actorId = new Types.ObjectId(actorId);
      if (action) filter.action = prefixPattern(action);
      const skip = (page - 1) * pageSize;
      const [items, total] = await Promise.all([
        AuditLog.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(pageSize),
        AuditLog.countDocuments(filter),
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
