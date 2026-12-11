import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireSuperAdmin,
  requirePermission,
} from "../../middleware/permission.js";
import { superAdminRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import {
  rejectSchoolSchema,
  suspendSchoolSchema,
  suspendUserSchema,
  objectIdParam,
  createSchoolBySuperAdminSchema,
  invitePlatformUserSchema,
  listUsersQuerySchema,
  settingCategoryParam,
  grantUserRoleSchema,
  revokeUserRoleSchema,
  forceAdminTransferSchema,
  type ForceAdminTransferInput,
} from "@fluxlearn/validation/admin";
import * as schools from "../schools/schools.controler.js";
import * as platformUsers from "../platform_users/platform_users.controller.js";
import * as systemSettings from "../system_settings/system_settings.controller.js";
import * as adminTransfer from "../admin_transfer/admin_transfer.service.js";
import { ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";

export const platformRouter: Router = Router();

// All /platform/* routes require super admin.
platformRouter.use(requireAuth, requireSuperAdmin, superAdminRateLimit);

platformRouter.get(
  "/stats",
  requirePermission("school:read_all"),
  schools.stats
);
platformRouter.get(
  "/schools",
  requirePermission("school:read_all"),
  schools.listAll
);
platformRouter.get(
  "/schools/pending",
  requirePermission("school:read_all"),
  schools.listPending
);
platformRouter.get(
  "/schools/:id",
  requirePermission("school:read_all"),
  validate({ params: objectIdParam }),
  schools.detail
);
platformRouter.post(
  "/schools",
  requirePermission("school:create_direct"),
  validate({ body: createSchoolBySuperAdminSchema }),
  schools.createBySuperAdmin
);
platformRouter.post(
  "/schools/:id/approve",
  requirePermission("school:approve"),
  validate({ params: objectIdParam }),
  schools.approve
);
platformRouter.post(
  "/schools/:id/reject",
  requirePermission("school:reject"),
  validate({ params: objectIdParam, body: rejectSchoolSchema }),
  schools.reject
);
platformRouter.post(
  "/schools/:id/suspend",
  requirePermission("school:suspend"),
  validate({ params: objectIdParam, body: suspendSchoolSchema }),
  schools.suspend
);
// move school ownership when the current admin can't hand over.
platformRouter.post(
  "/schools/:id/force-admin-transfer",
  requirePermission("admin_transfer:force"),
  validate({ params: objectIdParam, body: forceAdminTransferSchema }),
  async (req, res, next) => {
    try {
      const { targetEmail, reason } = req.body as ForceAdminTransferInput;
      const result = await adminTransfer.force(
        {
          userId: req.ctx!.userId,
          meta: {
            ip: req.ip ?? null,
            userAgent: req.get("user-agent") ?? null,
            requestId: req.requestId,
          },
        },
        paramId(req),
        targetEmail,
        reason
      );
      res.json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

platformRouter.post(
  "/schools/:id/reactivate",
  requirePermission("school:suspend"),
  validate({ params: objectIdParam }),
  schools.reactivate
);

// Platform users (super-admin-only directory + invite + suspend).
platformRouter.get(
  "/users",
  requirePermission("user:read_all"),
  validate({ query: listUsersQuerySchema }),
  platformUsers.list
);
platformRouter.post(
  "/users/invite",
  requirePermission("user:invite_platform"),
  validate({ body: invitePlatformUserSchema }),
  platformUsers.invite
);
platformRouter.post(
  "/users/:id/suspend",
  requirePermission("user:suspend"),
  validate({ params: objectIdParam, body: suspendUserSchema }),
  platformUsers.suspend
);
platformRouter.post(
  "/users/:id/reactivate",
  requirePermission("user:suspend"),
  validate({ params: objectIdParam }),
  platformUsers.reactivate
);
platformRouter.post(
  "/users/:id/roles",
  requirePermission("user:assign_role"),
  validate({ params: objectIdParam, body: grantUserRoleSchema }),
  platformUsers.grantRole
);
// POST (not DELETE) because the api-client doesn't ship a body with DELETE
// and we want the (role, schoolId) pair atomically validated by Zod.
platformRouter.post(
  "/users/:id/roles/revoke",
  requirePermission("user:assign_role"),
  validate({ params: objectIdParam, body: revokeUserRoleSchema }),
  platformUsers.revokeRole
);

// System settings (platform-wide config).
platformRouter.get(
  "/settings",
  requirePermission("system_setting:read"),
  systemSettings.listAll
);
platformRouter.get(
  "/settings/:category",
  requirePermission("system_setting:read"),
  validate({ params: settingCategoryParam }),
  systemSettings.getOne
);
platformRouter.patch(
  "/settings/:category",
  requirePermission("system_setting:write"),
  validate({ params: settingCategoryParam }),
  systemSettings.update
);
