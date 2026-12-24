import { Router } from "express";
import { Role, School, User, UserRole } from "@fluxlearn/db";
import {
  grantUserRoleSchema,
  objectIdParam,
} from "@fluxlearn/validation/admin";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { auditLogger } from "../../services/audit.service.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";
import { tenantId } from "../../utils/params.js";
import { syncUserRoleKeys } from "../../services/rbac/sync_role_key.js";

export const membersRouter: Router = Router();
membersRouter.use(requireAuth, requireTenant, generalRateLimit);

membersRouter.get(
  "/",
  requirePermission("user:assign_role:tenant"),
  async (req, res, next) => {
    try {
      const schoolId = tenantId(req.ctx!);
      const memberships = await UserRole.find({ schoolId }).populate(
        "roleId",
        "key"
      );
      const userIds = [...new Set(memberships.map((m) => m.userId.toString()))];
      const users = userIds.length
        ? await User.find({ _id: { $in: userIds } }).select(
            "firstName lastName email"
          )
        : [];
      const byId = new Map(users.map((u) => [u._id.toString(), u]));
      const rolesByUser = new Map<string, string[]>();
      for (const m of memberships) {
        const list = rolesByUser.get(m.userId.toString()) ?? [];
        const role = m.roleId as unknown as { key: string };
        list.push(role.key);
        rolesByUser.set(m.userId.toString(), list);
      }
      res.json(
        ok(
          userIds.flatMap((id) => {
            const user = byId.get(id);
            return user
              ? [
                  {
                    _id: id,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    email: user.email,
                    roles: rolesByUser.get(id) ?? [],
                  },
                ]
              : [];
          })
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

membersRouter.post(
  "/:id/roles",
  requirePermission("user:assign_role:tenant"),
  validate({ params: objectIdParam, body: grantUserRoleSchema }),
  async (req, res, next) => {
    try {
      const id = paramId(req);
      const { role } = req.body as { role: string };
      if (
        role === "school_admin" ||
        role === "super_admin" ||
        role === "user"
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          "This role cannot be assigned from the tenant member screen.",
          400
        );
      }
      const schoolId = tenantId(req.ctx!);
      const user = await User.findById(id);
      if (!user) throw new AppError("NOT_FOUND", "Member not found.", 404);
      const roleDoc = await Role.findOne({ key: role, schoolId });
      if (!roleDoc) throw new AppError("NOT_FOUND", "Role not found.", 404);
      await UserRole.updateOne(
        { userId: id, roleId: roleDoc._id, schoolId },
        { $setOnInsert: { userId: id, roleId: roleDoc._id, schoolId } },
        { upsert: true }
      );
      await syncUserRoleKeys(id);
      const roles = (
        await UserRole.find({ userId: id, schoolId }).populate("roleId", "key")
      ).map((m) => (m.roleId as unknown as { key: string }).key);
      await auditLogger.log(
        {
          schoolId,
          actorId: req.ctx!.userId,
          actorRoleAtTime: req.ctx!.role,
          action: "user_role.grant",
          resource: "user_role",
          resourceId: id,
          after: { role },
        },
        {
          ip: req.ip ?? null,
          userAgent: req.get("user-agent") ?? null,
          requestId: req.requestId,
        }
      );
      res.status(201).json(ok({ roles }));
    } catch (err) {
      next(err);
    }
  }
);

membersRouter.delete(
  "/:id/roles/:role",
  requirePermission("user:assign_role:tenant"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const id = paramId(req);
      const role = String(req.params.role);
      const schoolId = tenantId(req.ctx!);
      const roleDoc = await Role.findOne({ key: role, schoolId });
      if (!roleDoc) throw new AppError("NOT_FOUND", "Role not found.", 404);
      const result = await UserRole.deleteOne({
        userId: id,
        roleId: roleDoc._id,
        schoolId,
      });
      if (!result.deletedCount)
        throw new AppError("NOT_FOUND", "Member does not have that role.", 404);
      await syncUserRoleKeys(id);
      await auditLogger.log(
        {
          schoolId,
          actorId: req.ctx!.userId,
          actorRoleAtTime: req.ctx!.role,
          action: "user_role.revoke",
          resource: "user_role",
          resourceId: id,
          before: { role },
        },
        {
          ip: req.ip ?? null,
          userAgent: req.get("user-agent") ?? null,
          requestId: req.requestId,
        }
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
