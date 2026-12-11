// Super-admin platform surfaces for schools. Every route here is gated to a
// super admin - tenant admins may never list, approve or mutate other schools.
//
//   GET    /platform/stats
//   GET    /platform/schools
//   GET    /platform/schools/pending
//   POST   /platform/schools
//   GET    /platform/schools/:id
//   POST   /platform/schools/:id/approve
//   POST   /platform/schools/:id/reject
//   POST   /platform/schools/:id/suspend
//   POST   /platform/schools/:id/reactivate

import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { requireSuperAdmin } from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import {
  createSchoolBySuperAdminSchema,
  objectIdParam,
  rejectSchoolSchema,
  suspendSchoolSchema,
} from "@fluxlearn/validation/admin";
import * as controller from "./schools.controler.js";

export const platformRouter: Router = Router();
platformRouter.use(requireAuth, requireSuperAdmin, generalRateLimit);

platformRouter.get("/stats", controller.stats);

platformRouter.get("/schools", controller.listAll);
platformRouter.get("/schools/pending", controller.listPending);
platformRouter.post(
  "/schools",
  validate({ body: createSchoolBySuperAdminSchema }),
  controller.createBySuperAdmin
);

platformRouter.get(
  "/schools/:id",
  validate({ params: objectIdParam }),
  controller.detail
);
platformRouter.post(
  "/schools/:id/approve",
  validate({ params: objectIdParam }),
  controller.approve
);
platformRouter.post(
  "/schools/:id/reject",
  validate({ params: objectIdParam, body: rejectSchoolSchema }),
  controller.reject
);
platformRouter.post(
  "/schools/:id/suspend",
  validate({ params: objectIdParam, body: suspendSchoolSchema }),
  controller.suspend
);
platformRouter.post(
  "/schools/:id/reactivate",
  validate({ params: objectIdParam }),
  controller.reactivate
);
