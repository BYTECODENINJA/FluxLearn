// Hostel: rooms and who sleeps in each.
//   GET    /hostel/rooms              POST /hostel/rooms
//   PATCH  /hostel/rooms/:id          DELETE /hostel/rooms/:id
//   GET    /hostel/rooms/:id/occupants
//   POST   /hostel/rooms/:id/occupants            { studentId } (moves if housed)
//   POST   /hostel/rooms/:id/occupants/:subId/vacate

import { Router } from "express";
import { Types } from "mongoose";
import { HostelAllocation, HostelRoom, Student } from "@fluxlearn/db";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  allocateBedSchema,
  createRoomSchema,
  idSubIdParams,
  updateRoomSchema,
  type AllocateBedInput,
  type CreateRoomInput,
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

export const hostelRouter: Router = Router();
hostelRouter.use(requireAuth, requireTenant, generalRateLimit);

type RoomDoc = NonNullable<Awaited<ReturnType<typeof HostelRoom.findOne>>>;
type AllocationDoc = NonNullable<
  Awaited<ReturnType<typeof HostelAllocation.findOne>>
>;

function roomShape(room: RoomDoc, occupied: number) {
  return { ...room.toJSON(), occupied };
}

async function occupancy(ctx: TenantContext): Promise<Map<string, number>> {
  const rows = await HostelAllocation.aggregate<{
    _id: Types.ObjectId;
    n: number;
  }>([
    {
      $match: {
        schoolId: ctx.schoolId,
        deletedAt: null,
        vacatedAt: null,
      },
    },
    { $group: { _id: "$roomId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r.n]));
}

async function shapeOccupants(ctx: TenantContext, rows: AllocationDoc[]) {
  const students = await studentRows(
    ctx,
    rows.map((r) => r.studentId)
  );
  return rows.map((r) => ({
    _id: r._id.toString(),
    roomId: r.roomId.toString(),
    allocatedAt: r.allocatedAt.toISOString(),
    ...(students.get(r.studentId.toString()) ?? {
      studentId: r.studentId.toString(),
      name: "Removed student",
      admissionNumber: "",
      placement: null,
    }),
  }));
}

hostelRouter.get(
  "/rooms",
  requirePermission("hostel:read"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const [rooms, occ] = await Promise.all([
        withTenant(HostelRoom, ctx).find().sort({
          building: 1,
          roomNumber: 1,
        }),
        occupancy(ctx),
      ]);
      res.json(
        ok(rooms.map((r) => roomShape(r, occ.get(r._id.toString()) ?? 0)))
      );
    } catch (err) {
      next(err);
    }
  }
);

hostelRouter.post(
  "/rooms",
  requirePermission("hostel:manage"),
  validate({ body: createRoomSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as CreateRoomInput;
      if (
        await withTenant(HostelRoom, ctx).findOne({
          building: body.building,
          roomNumber: body.roomNumber,
        })
      ) {
        throw new AppError(
          "CONFLICT",
          "That room already exists in this building.",
          409
        );
      }
      const created = await withTenant(HostelRoom, ctx).create(body);
      await auditLogger.log(
        {
          ...audit(req),
          action: "hostel.room.create",
          resource: "hostel_room",
          resourceId: created._id,
          after: created.toObject(),
        },
        reqMeta(req)
      );
      res.status(201).json(ok(roomShape(created, 0)));
    } catch (err) {
      next(err);
    }
  }
);

hostelRouter.patch(
  "/rooms/:id",
  requirePermission("hostel:manage"),
  validate({ params: objectIdParam, body: updateRoomSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(HostelRoom, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Room not found.", 404);
      const body = req.body as Partial<CreateRoomInput>;
      const building = body.building ?? before.building;
      const roomNumber = body.roomNumber ?? before.roomNumber;
      if (building !== before.building || roomNumber !== before.roomNumber) {
        const duplicate = await withTenant(HostelRoom, ctx).findOne({
          _id: { $ne: id },
          building,
          roomNumber,
        });
        if (duplicate) {
          throw new AppError(
            "CONFLICT",
            "That room already exists in this building.",
            409
          );
        }
      }
      const occ = (await occupancy(ctx)).get(id.toString()) ?? 0;
      if (body.capacity !== undefined && body.capacity < occ) {
        throw new AppError(
          "CONFLICT",
          `${occ} students live here; capacity can't go below that.`,
          409
        );
      }
      await withTenant(HostelRoom, ctx).updateOne({ _id: id }, { $set: body });
      const after = await withTenant(HostelRoom, ctx).findById(id.toString());
      if (!after) throw new AppError("NOT_FOUND", "Room not found.", 404);
      await auditLogger.log(
        {
          ...audit(req),
          action: "hostel.room.update",
          resource: "hostel_room",
          resourceId: id,
          before: before.toObject(),
          after: after.toObject(),
        },
        reqMeta(req)
      );
      res.json(ok(roomShape(after, occ)));
    } catch (err) {
      next(err);
    }
  }
);

hostelRouter.delete(
  "/rooms/:id",
  requirePermission("hostel:manage"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(HostelRoom, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Room not found.", 404);
      if (
        (await withTenant(HostelAllocation, ctx).countDocuments({
          roomId: id,
          vacatedAt: null,
        })) > 0
      ) {
        throw new AppError(
          "CONFLICT",
          "Move the students in this room first.",
          409
        );
      }
      await withTenant(HostelRoom, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          ...audit(req),
          action: "hostel.room.delete",
          resource: "hostel_room",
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

hostelRouter.get(
  "/rooms/:id/occupants",
  requirePermission("hostel:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      if (!(await withTenant(HostelRoom, ctx).findById(id.toString()))) {
        throw new AppError("NOT_FOUND", "Room not found.", 404);
      }
      const rows = await withTenant(HostelAllocation, ctx)
        .find({ roomId: id, vacatedAt: null })
        .sort({ allocatedAt: 1 });
      res.json(ok(await shapeOccupants(ctx, rows)));
    } catch (err) {
      next(err);
    }
  }
);

hostelRouter.post(
  "/rooms/:id/occupants",
  requirePermission("hostel:manage"),
  validate({ params: objectIdParam, body: allocateBedSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const room = await withTenant(HostelRoom, ctx).findById(id.toString());
      if (!room) throw new AppError("NOT_FOUND", "Room not found.", 404);
      const { studentId: sid } = req.body as AllocateBedInput;
      const studentId = new Types.ObjectId(sid);
      const student = await withTenant(Student, ctx).findById(sid);
      if (!student) throw new AppError("NOT_FOUND", "Student not found.", 404);
      const current = await withTenant(HostelAllocation, ctx).findOne({
        studentId,
        vacatedAt: null,
      });
      if (current?.roomId.equals(room._id)) {
        throw new AppError("CONFLICT", "Already in this room.", 409);
      }
      const occ = (await occupancy(ctx)).get(id.toString()) ?? 0;
      if (occ >= room.capacity) {
        throw new AppError("CONFLICT", "This room is full.", 409);
      }
      const now = new Date();
      if (current) {
        await withTenant(HostelAllocation, ctx).updateOne(
          { _id: current._id },
          { $set: { vacatedAt: now } }
        );
      }
      const created = await withTenant(HostelAllocation, ctx).create({
        roomId: room._id,
        studentId,
        allocatedAt: now,
        vacatedAt: null,
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "hostel.allocate",
          resource: "hostel_room",
          resourceId: id,
          before: current
            ? {
                allocationId: current._id,
                roomId: current.roomId,
              }
            : null,
          after: {
            allocationId: created._id,
            studentId,
            roomId: room._id,
          },
        },
        reqMeta(req)
      );
      const [shaped] = await shapeOccupants(ctx, [created]);
      res.status(201).json(ok({ ...shaped, moved: Boolean(current) }));
    } catch (err) {
      next(err);
    }
  }
);

hostelRouter.post(
  "/rooms/:id/occupants/:subId/vacate",
  requirePermission("hostel:manage"),
  validate({ params: idSubIdParams }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const roomId = paramId(req);
      if (!(await withTenant(HostelRoom, ctx).findById(roomId.toString()))) {
        throw new AppError("NOT_FOUND", "Room not found.", 404);
      }
      const row = await withTenant(HostelAllocation, ctx).findOne({
        _id: paramId(req, "subId"),
        roomId,
        vacatedAt: null,
      });
      if (!row) throw new AppError("NOT_FOUND", "Occupant not found.", 404);
      await withTenant(HostelAllocation, ctx).updateOne(
        { _id: row._id },
        { $set: { vacatedAt: new Date() } }
      );
      await auditLogger.log(
        {
          ...audit(req),
          action: "hostel.vacate",
          resource: "hostel_room",
          resourceId: roomId,
          before: {
            allocationId: row._id,
            studentId: row.studentId,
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
