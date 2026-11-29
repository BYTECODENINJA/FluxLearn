import type { RequestHandler } from "express";
import type { Permision } from "@fluxlearn/types/permisions";
import { AppError } from "../utils/envelope.js";

export function requirePermission(...needed: Permision[]): RequestHandler {
  return (req, _res, next) => {
    const ctx = req.ctx;
    if (!ctx)
      return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
    for (const p of needed) {
      if (!ctx.permissions.has(p)) {
        return next(new AppError("FORBIDDEN", `Missing permission: ${p}`, 403));
      }
    }
    next();
  };
}

// Pass if the user holds *any* of the listed permissions. Useful for routes
// where multiple roles legitimately read the same resource at different
// scopes (e.g. teachers via `:own_classes`, admins via `:all`).
export function requireAnyPermission(...allowed: Permision[]): RequestHandler {
  return (req, _res, next) => {
    const ctx = req.ctx;
    if (!ctx)
      return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
    if (!allowed.some((p) => ctx.permissions.has(p))) {
      return next(
        new AppError("FORBIDDEN", `Missing one of: ${allowed.join(", ")}`, 403)
      );
    }
    next();
  };
}

export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  const ctx = req.ctx;
  if (!ctx)
    return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
  if (ctx.role !== "super_admin") {
    return next(new AppError("FORBIDDEN", "Super admin only.", 403));
  }
  next();
};

export const requireTenant: RequestHandler = (req, _res, next) => {
  const ctx = req.ctx;
  if (!ctx)
    return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
  if (!ctx.schoolId) {
    return next(
      new AppError(
        "TENANT_MISMATCH",
        "This route requires a tenant context.",
        403
      )
    );
  }
  next();
};
