import type { Request, Response, NextFunction } from "express";
import { paramId } from "../../utils/params.js";
import { ok } from "../../utils/envelope.js";
import * as service from "./platform_users.service.js";
import type {
  InvitePlatformUserInput,
  ListUsersQueryInput,
  SuspendUserInput,
  GrantUserRoleInput,
  RevokeUserRoleInput,
} from "@fluxlearn/validation/admin";

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.listUsers(
      req.query as unknown as ListUsersQueryInput
    );
    res.status(200).json(ok(result));
  } catch (err) {
    next(err);
  }
}

export async function invite(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const result = await service.inviteSuperAdmin(
      req.body as InvitePlatformUserInput,
      {
        userId: req.ctx.userId,
        meta: meta(req),
      }
    );
    res.status(201).json(ok(result));
  } catch (err) {
    next(err);
  }
}

export async function suspend(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const user = await service.suspendUser(id, req.body as SuspendUserInput, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res
      .status(200)
      .json(ok({ id: user._id.toString(), isActive: user.isActive }));
  } catch (err) {
    next(err);
  }
}

export async function reactivate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const user = await service.reactivateUser(id, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res
      .status(200)
      .json(ok({ id: user._id.toString(), isActive: user.isActive }));
  } catch (err) {
    next(err);
  }
}

export async function grantRole(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const result = await service.grantUserRole(
      id,
      req.body as GrantUserRoleInput,
      {
        userId: req.ctx.userId,
        meta: meta(req),
      }
    );
    res.status(200).json(ok(result));
  } catch (err) {
    next(err);
  }
}

export async function revokeRole(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const result = await service.revokeUserRole(
      id,
      req.body as RevokeUserRoleInput,
      {
        userId: req.ctx.userId,
        meta: meta(req),
      }
    );
    res.status(200).json(ok(result));
  } catch (err) {
    next(err);
  }
}
