import type { Request, Response, NextFunction } from "express";
import type { SystemSettingCategory } from "@fluxlearn/db";
import { ok } from "../../utils/envelope.js";
import * as service from "./system_settings.service.js";

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

export async function listAll(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await service.listAllSettings();
    res.status(200).json(ok(data));
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction) {
  try {
    const category = req.params.category as SystemSettingCategory;
    const data = await service.getCategory(category);
    res.status(200).json(ok(data));
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const category = req.params.category as SystemSettingCategory;
    const data = await service.updateCategory(category, req.body, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res.status(200).json(ok(data));
  } catch (err) {
    next(err);
  }
}
