// The signed-in member's own school ( school:read:tenant
// school:update:tenant). Status, approval and ownership are never editable
// here - those belong to the super admin and the admin transfer flow.
//
//   GET   /schools/current
//   PATCH /schools/current

import { Router, type Request } from "express";
import { School } from "@fluxlearn/db";
import {
  updateSchoolProfileSchema,
  type UpdateSchoolProfileInput,
} from "@fluxlearn/validation/schools";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { auditLogger } from "../../services/audit.service.js";
import { AppError, ok } from "../../utils/envelope.js";
import { tenantId } from "../../utils/params.js";

export const schoolProfileRouter: Router = Router();
schoolProfileRouter.use(requireAuth, requireTenant, generalRateLimit);

const FIELDS = [
  "name",
  "type",
  "address",
  "contactEmail",
  "contactPhone",
  "expectedStudentCount",
  "locale",
  "currency",
] as const;

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

// School is the tenant root: it is looked up by the caller's own schoolId,
// never by an id from the request.
async function loadOwn(req: Request) {
  const school = await School.findOne({
    _id: tenantId(req.ctx!),
    deletedAt: null,
  });
  if (!school) throw new AppError("NOT_FOUND", "School not found.", 404);
  return school;
}

function shape(school: Awaited<ReturnType<typeof loadOwn>>) {
  return {
    _id: school._id.toString(),
    name: school.name,
    type: school.type,
    address: school.address,
    contactEmail: school.contactEmail,
    contactPhone: school.contactPhone,
    expectedStudentCount: school.expectedStudentCount,
    locale: school.locale,
    currency: school.currency,
    status: school.status,
    approvedAt: school.approvedAt,
    createdAt: school.createdAt,
  };
}

schoolProfileRouter.get(
  "/",
  requirePermission("school:read:tenant"),
  async (req, res, next) => {
    try {
      res.json(ok(shape(await loadOwn(req))));
    } catch (err) {
      next(err);
    }
  }
);

schoolProfileRouter.patch(
  "/",
  requirePermission("school:update:tenant"),
  validate({ body: updateSchoolProfileSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const before = await loadOwn(req);
      const body = req.body as UpdateSchoolProfileInput;
      const set: Record<string, unknown> = {};
      for (const key of FIELDS)
        if (body[key] !== undefined) set[key] = body[key];
      await School.updateOne(
        { _id: before._id },
        { $set: { ...set, updatedBy: ctx.userId } }
      );
      const after = await loadOwn(req);
      const pick = (s: typeof before) =>
        Object.fromEntries(
          Object.keys(set).map((k) => [k, s.get(k) as unknown])
        );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "school.update",
          resource: "school",
          resourceId: before._id,
          before: pick(before),
          after: pick(after),
        },
        meta(req)
      );
      res.json(ok(shape(after)));
    } catch (err) {
      next(err);
    }
  }
);
