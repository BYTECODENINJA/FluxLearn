// Transport: bus routes with stops, and the students on each.
//   GET    /transport/routes              POST /transport/routes
//   PATCH  /transport/routes/:id          DELETE /transport/routes/:id
//   GET    /transport/routes/:id/riders
//   POST   /transport/routes/:id/riders   { studentId, stopName }
//   DELETE /transport/routes/:id/riders/:subId  (assignment id)

import { Router } from "express";
import type { Types } from "mongoose";
import { Student, TransportAssignment, TransportRoute } from "@fluxlearn/db";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  assignRiderSchema,
  createRouteSchema,
  idSubIdParams,
  updateRouteSchema,
  type AssignRiderInput,
  type CreateRouteInput,
} from "@fluxlearn/validation/operations";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import type { TenantContext } from "../../types/context.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";
import { audit, reqMeta } from "./_shared.js";
import { studentRows } from "./facilities.js";

export const transportRouter: Router = Router();
transportRouter.use(requireAuth, requireTenant, generalRateLimit);

type RouteDoc = NonNullable<Awaited<ReturnType<typeof TransportRoute.findOne>>>;
type AssignmentDoc = NonNullable<
  Awaited<ReturnType<typeof TransportAssignment.findOne>>
>;

function routeShape(route: RouteDoc, riders: number) {
  return { ...route.toJSON(), riders };
}

async function riderCounts(ctx: TenantContext): Promise<Map<string, number>> {
  const rows = await TransportAssignment.aggregate<{
    _id: Types.ObjectId;
    n: number;
  }>([
    { $match: { schoolId: ctx.schoolId, deletedAt: null } },
    { $group: { _id: "$routeId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r.n]));
}

async function shapeRiders(ctx: TenantContext, rows: AssignmentDoc[]) {
  const students = await studentRows(
    ctx,
    rows.map((r) => r.studentId)
  );
  return rows.map((r) => ({
    _id: r._id.toString(),
    routeId: r.routeId.toString(),
    stopName: r.stopName,
    ...(students.get(r.studentId.toString()) ?? {
      studentId: r.studentId.toString(),
      name: "Removed student",
      admissionNumber: "",
      placement: null,
    }),
  }));
}

transportRouter.get(
  "/routes",
  requirePermission("transport:read"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const [routes, counts] = await Promise.all([
        withTenant(TransportRoute, ctx).find().sort({ name: 1 }),
        riderCounts(ctx),
      ]);
      res.json(
        ok(routes.map((r) => routeShape(r, counts.get(r._id.toString()) ?? 0)))
      );
    } catch (err) {
      next(err);
    }
  }
);

transportRouter.post(
  "/routes",
  requirePermission("transport:manage"),
  validate({ body: createRouteSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const created = await withTenant(TransportRoute, ctx).create(
        req.body as CreateRouteInput
      );
      await auditLogger.log(
        {
          ...audit(req),
          action: "transport.route.create",
          resource: "transport_route",
          resourceId: created._id,
          after: created.toObject(),
        },
        reqMeta(req)
      );
      res.status(201).json(ok(routeShape(created, 0)));
    } catch (err) {
      next(err);
    }
  }
);

transportRouter.patch(
  "/routes/:id",
  requirePermission("transport:manage"),
  validate({ params: objectIdParam, body: updateRouteSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(TransportRoute, ctx).findById(
        id.toString()
      );
      if (!before) throw new AppError("NOT_FOUND", "Route not found.", 404);
      const body = req.body as Partial<CreateRouteInput>;
      if (body.capacity !== undefined) {
        const riders = (await riderCounts(ctx)).get(id.toString()) ?? 0;
        if (body.capacity < riders) {
          throw new AppError(
            "CONFLICT",
            `${riders} students ride this route; capacity can't go below that.`,
            409
          );
        }
      }
      await withTenant(TransportRoute, ctx).updateOne(
        { _id: id },
        { $set: body }
      );
      const after = await withTenant(TransportRoute, ctx).findById(
        id.toString()
      );
      if (!after) throw new AppError("NOT_FOUND", "Route not found.", 404);
      const riders = (await riderCounts(ctx)).get(id.toString()) ?? 0;
      await auditLogger.log(
        {
          ...audit(req),
          action: "transport.route.update",
          resource: "transport_route",
          resourceId: id,
          before: before.toObject(),
          after: after.toObject(),
        },
        reqMeta(req)
      );
      res.json(ok(routeShape(after, riders)));
    } catch (err) {
      next(err);
    }
  }
);

transportRouter.delete(
  "/routes/:id",
  requirePermission("transport:manage"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(TransportRoute, ctx).findById(
        id.toString()
      );
      if (!before) throw new AppError("NOT_FOUND", "Route not found.", 404);
      if (
        (await withTenant(TransportAssignment, ctx).countDocuments({
          routeId: id,
        })) > 0
      ) {
        throw new AppError(
          "CONFLICT",
          "Move or remove this route's riders first.",
          409
        );
      }
      await withTenant(TransportRoute, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          ...audit(req),
          action: "transport.route.delete",
          resource: "transport_route",
          resourceId: id,
          before: before.toObject(),
        },
        reqMeta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);

transportRouter.get(
  "/routes/:id/riders",
  requirePermission("transport:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      if (!(await withTenant(TransportRoute, ctx).findById(id.toString()))) {
        throw new AppError("NOT_FOUND", "Route not found.", 404);
      }
      const rows = await withTenant(TransportAssignment, ctx)
        .find({ routeId: id })
        .sort({ createdAt: 1 });
      res.json(ok(await shapeRiders(ctx, rows)));
    } catch (err) {
      next(err);
    }
  }
);

transportRouter.post(
  "/routes/:id/riders",
  requirePermission("transport:manage"),
  validate({ params: objectIdParam, body: assignRiderSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const route = await withTenant(TransportRoute, ctx).findById(
        id.toString()
      );
      if (!route) throw new AppError("NOT_FOUND", "Route not found.", 404);
      const body = req.body as AssignRiderInput;
      const student = await withTenant(Student, ctx).findById(body.studentId);
      if (!student) throw new AppError("NOT_FOUND", "Student not found.", 404);

      const current = await withTenant(TransportAssignment, ctx).findOne({
        studentId: student._id,
      });
      if (current?.routeId.equals(route._id)) {
        throw new AppError(
          "CONFLICT",
          "This student is already on this route.",
          409
        );
      }
      const riders = (await riderCounts(ctx)).get(route._id.toString()) ?? 0;
      if (riders >= route.capacity) {
        throw new AppError("CONFLICT", "This route is full.", 409);
      }
      if (current) {
        // A student rides one route at a time: release the old seat first.
        await withTenant(TransportAssignment, ctx).softDelete({
          _id: current._id,
        });
      }
      const created = await withTenant(TransportAssignment, ctx).create({
        routeId: route._id,
        studentId: student._id,
        stopName: body.stopName,
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "transport.rider.assign",
          resource: "transport_route",
          resourceId: route._id,
          before: current
            ? {
                assignmentId: current._id,
                routeId: current.routeId,
                stopName: current.stopName,
              }
            : null,
          after: {
            assignmentId: created._id,
            studentId: student._id,
            stopName: created.stopName,
          },
        },
        reqMeta(req)
      );
      const [shaped] = await shapeRiders(ctx, [created]);
      res.status(201).json(ok({ ...shaped, moved: Boolean(current) }));
    } catch (err) {
      next(err);
    }
  }
);

transportRouter.delete(
  "/routes/:id/riders/:subId",
  requirePermission("transport:manage"),
  validate({ params: idSubIdParams }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const routeId = paramId(req);
      if (
        !(await withTenant(TransportRoute, ctx).findById(routeId.toString()))
      ) {
        throw new AppError("NOT_FOUND", "Route not found.", 404);
      }
      const assignment = await withTenant(TransportAssignment, ctx).findOne({
        _id: paramId(req, "subId"),
        routeId,
      });
      if (!assignment) {
        throw new AppError("NOT_FOUND", "Rider assignment not found.", 404);
      }
      await withTenant(TransportAssignment, ctx).softDelete({
        _id: assignment._id,
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "transport.rider.remove",
          resource: "transport_route",
          resourceId: routeId,
          before: {
            assignmentId: assignment._id,
            studentId: assignment.studentId,
            stopName: assignment.stopName,
          },
        },
        reqMeta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
