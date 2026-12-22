import { Router, type Request } from "express";
import { type Types } from "mongoose";
import { paramId, tenantId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createStaffSchema,
  updateStaffSchema,
  listStaffQuery,
} from "@fluxlearn/validation/people";
import { Staff, User, UserRole, Role } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { assertEmployeeIdFree, withAccountRollback } from "./_employee.js";
import { auditLogger } from "../../services/audit.service.js";
import { hashPassword } from "../../utils/argon.js";
import { ok, AppError } from "../../utils/envelope.js";
import { removeTenantMembership } from "../../repositories/membership.repo.js";
import { searchPattern } from "../../utils/regex.js";
import { employeeRecords } from "./_overview.js";
import { withDecryptedPii, withListPii, piiDateInput } from "./_pil.js";
import { randomBytes } from "node:crypto";
import {
  sendAccountInvite,
  type InviteTarget,
} from "../../services/rbac/account_invite.js";

export const staffRouter: Router = Router();
staffRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

staffRouter.get(
  "/",
  requirePermission("staff:read"),
  validate({ query: listStaffQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, q } = req.query as unknown as {
        page: number;
        pageSize: number;
        q?: string;
      };
      const skip = (page - 1) * pageSize;
      const filter = q
        ? {
            $or: [
              { firstName: searchPattern(q) },
              { lastName: searchPattern(q) },
              { employeeId: searchPattern(q) },
              { department: searchPattern(q) },
            ],
          }
        : {};
      const repo = withTenant(Staff, ctx);
      const [items, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ lastName: 1, firstName: 1 })
          .skip(skip)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(
        ok(items.map(withListPii), {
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

staffRouter.get(
  "/:id",
  requirePermission("staff:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const member = await withTenant(Staff, ctx).findById(
        paramId(req).toString()
      );
      if (!member)
        throw new AppError("NOT_FOUND", "Staff member not found.", 404);
      res.json(ok(withDecryptedPii(member)));
    } catch (err) {
      next(err);
    }
  }
);

// GET /staff/:id/overview — profile page: attendance and pay.
staffRouter.get(
  "/:id/overview",
  requirePermission("staff:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const member = await withTenant(Staff, ctx).findById(
        paramId(req).toString()
      );
      if (!member)
        throw new AppError("NOT_FOUND", "Staff member not found.", 404);
      res.json(ok(await employeeRecords(ctx, { staffId: member._id })));
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.post(
  "/",
  requirePermission("staff:create"),
  validate({ body: createStaffSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        employeeId: string;
        firstName: string;
        lastName: string;
        email?: string;
        designation?: string;
        department?: string;
        phone?: string;
        dateOfBirth?: Date;
        address?: string;
        joinedAt?: Date;
      };

      // Before any account is created — see teachers.routes.ts.
      await assertEmployeeIdFree(Staff, ctx, body.employeeId);

      let userId: Types.ObjectId | null = null;
      let invitee: InviteTarget | null = null;
      if (body.email) {
        const lower = body.email.toLowerCase();
        const existing = await User.findOne({ email: lower });
        if (existing)
          throw new AppError(
            "CONFLICT",
            "A user with this email already exists.",
            409
          );
        const user = await User.create({
          email: lower,
          passwordHash: await hashPassword(
            randomBytes(24).toString("base64url")
          ),
          firstName: body.firstName,
          lastName: body.lastName,
          isActive: true,
          emailVerifiedAt: null,
        });
        const staffRole = await Role.findOne({
          key: "staff",
          schoolId: ctx.schoolId,
        });
        if (staffRole) {
          await UserRole.create({
            userId: user._id,
            roleId: staffRole._id,
            schoolId: ctx.schoolId,
          });
        }
        userId = user._id;
        invitee = user;
      }

      const createStaff = () =>
        withTenant(Staff, ctx).create({
          userId,
          employeeId: body.employeeId,
          firstName: body.firstName,
          lastName: body.lastName,
          designation: body.designation ?? "",
          department: body.department ?? "",
          phone: (body.phone ?? null) as never,
          dateOfBirth: piiDateInput(body.dateOfBirth ?? null) as never,
          address: (body.address ?? null) as never,
          joinedAt: body.joinedAt ?? null,
        });
      const created = userId
        ? await withAccountRollback(userId, createStaff)
        : await createStaff();

      // A new sign-in gets a set-password email, like a teacher's. Best-effort:
      // the staff member is saved either way.
      const invited = invitee
        ? await sendAccountInvite({
            user: invitee,
            roleLabel: "a staff member",
            schoolId: tenantId(ctx),
          })
        : null;
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "staff.create",
          resource: "staff",
          resourceId: created._id,
          after: { employeeId: created.employeeId },
          ...(invited === null
            ? {}
            : { metadata: { inviteEmail: invited ? "sent" : "failed" } }),
        },
        meta(req)
      );
      res.status(201).json(ok(withDecryptedPii(created)));
    } catch (err) {
      next(err);
    }
  }
);
staffRouter.patch(
  "/:id",
  requirePermission("staff:update"),
  validate({ params: objectIdParam, body: updateStaffSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Staff, ctx).findById(id.toString());
      if (!before)
        throw new AppError("NOT_FOUND", "Staff member not found.", 404);

      const body = req.body as Record<string, unknown> & { dateOfBirth?: Date };
      const update: Record<string, unknown> = { ...body };
      if ("dateOfBirth" in body)
        update.dateOfBirth = piiDateInput(body.dateOfBirth ?? null);

      await withTenant(Staff, ctx).updateOne({ _id: id }, { $set: update });
      const after = await withTenant(Staff, ctx).findById(id.toString());
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "staff.update",
          resource: "staff",
          resourceId: id,
          before: { employeeId: before.employeeId },
          after: { employeeId: after?.employeeId },
        },
        meta(req)
      );
      res.json(ok(after ? withDecryptedPii(after) : null));
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.delete(
  "/:id",
  requirePermission("staff:delete"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Staff, ctx).findById(id.toString());
      if (!before)
        throw new AppError("NOT_FOUND", "Staff member not found.", 404);
      await withTenant(Staff, ctx).softDelete({ _id: id });
      const accessRevoked = await removeTenantMembership(
        ctx,
        before.userId,
        "staff"
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "staff.delete",
          resource: "staff",
          resourceId: id,
          before: { employeeId: before.employeeId },
          after: { accessRevoked },
        },
        meta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
