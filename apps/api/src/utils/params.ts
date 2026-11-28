// because wildcard / repeated params can match multiple segments. Our routes
// always validate the param with Zod before the handler runs, so by the time
// we read it the value is a single string - these helpers make that contract
// explicit at the type boundary instead of casting at every call site.

import type { Request } from "express";
import { Types } from "mongoose";
import type { TenantContext } from "../types/context.js";
import { AppError } from "./envelope.js";

// Narrowing helper: `ctx.schoolId` is `ObjectId | null` in the type because
// super-admin contexts have no tenant. Past `requireTenant`, the value is
// non-null at runtime - this gives the type system the same guarantee.
export function tenantId(ctx: TenantContext): Types.ObjectId {
  if (!ctx.schoolId) {
    throw new AppError(
      "TENANT_MISMATCH",
      "This operation requires a tenant context.",
      403
    );
  }
  return ctx.schoolId;
}

export function paramStr(req: Request, key: string): string {
  const v = req.params[key];
  if (typeof v !== "string" || v.length === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Missing or invalid path param :${key}`,
      400
    );
  }
  return v;
}

export function paramId(req: Request, key = "id"): Types.ObjectId {
  const v = paramStr(req, key);
  if (!Types.ObjectId.isValid(v)) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Path param :${key} is not a valid id`,
      400
    );
  }
  return new Types.ObjectId(v);
}
