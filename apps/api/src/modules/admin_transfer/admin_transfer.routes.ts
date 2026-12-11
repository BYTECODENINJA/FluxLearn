import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { validate } from "../../middleware/validate.js";
import { ok } from "../../utils/envelope.js";
import {
  initiateAdminTransferSchema,
  acceptAdminTransferSchema,
} from "@fluxlearn/validation/admin";
import * as service from "./admin_transfer.service.js";

export const adminTransferRouter: Router = Router();

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

adminTransferRouter.post(
  "/initiate",
  requireAuth,
  requireTenant,
  requirePermission("school:update:tenant"),
  validate({ body: initiateAdminTransferSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.ctx?.schoolId) throw new Error("missing tenant context");
      const { targetEmail } = req.body as { targetEmail: string };
      await service.initiate(
        { userId: req.ctx.userId, schoolId: req.ctx.schoolId, meta: meta(req) },
        targetEmail
      );
      res.status(202).json(ok({ ok: true }));
    } catch (err) {
      next(err);
    }
  }
);

adminTransferRouter.post(
  "/accept",
  requireAuth,
  validate({ body: acceptAdminTransferSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.ctx) throw new Error("missing auth context");
      const { token } = req.body as { token: string };
      const result = await service.accept(
        { userId: req.ctx.userId, meta: meta(req) },
        token
      );
      res.status(200).json(ok(result));
    } catch (err) {
      next(err);
    }
  }
);

// Lets the accept page show which school is on offer before confirming.
// POST so the token stays out of URLs and access logs.
adminTransferRouter.post(
  "/preview",
  requireAuth,
  validate({ body: acceptAdminTransferSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.ctx) throw new Error("missing auth context");
      const { token } = req.body as { token: string };
      res.json(ok(await service.preview({ userId: req.ctx.userId }, token)));
    } catch (err) {
      next(err);
    }
  }
);
