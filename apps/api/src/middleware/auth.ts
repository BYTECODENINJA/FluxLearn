import type { Request, RequestHandler } from "express";
import { Types } from "mongoose";
import { AppError } from "../utils/envelope.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { COOKIE_ACCESS, verifyCsrfToken } from "../utils/cookies.js";
import { resolveUserPermissions } from "../services/rbac/resolver.js";
import { assertSchoolOpen } from "../services/school_status.js";
import { User } from "@fluxlearn/db";
import { logger } from "../utils/logger.js";

const IS_DEV = process.env.NODE_ENV !== "production";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// Full paths. requireAuth usually runs as router-level middleware, where
// `req.path` is relative to the router's mount point - so match on
// baseUrl + path, never on `req.path` alone.
const CSRF_EXEMPT_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/refresh",
  "/api/v1/schools/signup",
]);

export function isCsrfExempt(req: Pick<Request, "baseUrl" | "path">): boolean {
  const full = `${req.baseUrl}${req.path}`.replace(/\/+$/u, "") || "/";
  return CSRF_EXEMPT_PATHS.has(full);
}

interface AuthOptions {
  // Refuse sessions whose school is not active (suspended, pending, rejected).
  // Off only for sign-out, so a member of a frozen school can still end the
  // session and clear their cookies.
  requireOpenSchool: boolean;
  // When false, an absent or invalid session is not an error: the request
  // continues with no `ctx`, letting the handler serve signed-out callers.
  required: boolean;
}

function authenticate({
  requireOpenSchool,
  required,
}: AuthOptions): RequestHandler {
  return async (req, _res, next) => {
    try {
      const cookies = req.cookies as
        Record<string, string | undefined> | undefined;
      const token = cookies?.[COOKIE_ACCESS];
      if (!token && !required) {
        next();
        return;
      }
      if (!token) {
        if (IS_DEV) {
          // Dev diagnostic: tell browser-isn't-sending-cookies apart from
          // proxy-stripped-them. Cookie names only - never their values.
          logger.warn(
            {
              path: req.originalUrl.split("?")[0],
              method: req.method,
              cookieNames: cookies ? Object.keys(cookies) : [],
              hasCookieHeader: Boolean(req.headers.cookie),
            },
            "[requireAuth] no access cookie"
          );
        }
        throw new AppError("UNAUTHENTICATED", "Missing access token.", 401);
      }

      const claims = await verifyAccessToken(token);
      const userId = new Types.ObjectId(claims.sub);
      const schoolId = claims.sid ? new Types.ObjectId(claims.sid) : null;

      const user = await User.findById(userId);
      if (!user || !user.isActive || user.deletedAt) {
        throw new AppError("INACTIVE_ACCOUNT", "Account is inactive.", 401);
      }

      // A tenant session ends the moment its school stops being active. 401
      // tells the client to clear its session rather than treat this as a
      // per-route permission error.
      if (requireOpenSchool && schoolId) {
        await assertSchoolOpen(schoolId, 401);
      }

      const resolved = await resolveUserPermissions(userId, schoolId);
      if (!resolved) {
        throw new AppError("FORBIDDEN", "No active role in this context.", 403);
      }

      if (
        MUTATING_METHODS.has(req.method.toUpperCase()) &&
        !isCsrfExempt(req)
      ) {
        const csrfHeader = req.get("x-csrf-token");
        if (!verifyCsrfToken(csrfHeader)) {
          throw new AppError(
            "CSRF_INVALID",
            "Invalid or missing CSRF token.",
            403
          );
        }
      }

      req.ctx = {
        userId,
        schoolId,
        role: resolved.primaryRole,
        permissions: resolved.permissions,
        ip: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        requestId: (req as Request & { id?: string }).id ?? "",
      };

      next();
    } catch (err) {
      if (required) {
        next(err);
        return;
      }
      next();
    }
  };
}

export const requireAuth: RequestHandler = authenticate({
  requireOpenSchool: true,
  required: true,
});

export const requireAuthAllowClosedSchool: RequestHandler = authenticate({
  requireOpenSchool: false,
  required: true,
});

// Sign-out must work even when the school is frozen or the session is already
// unusable, so the response can clear cookies.
export const requireAuthForSignOut: RequestHandler =
  requireAuthAllowClosedSchool;

// Resolves the session when one is present, otherwise continues signed out.
export const optionalAuth: RequestHandler = authenticate({
  requireOpenSchool: true,
  required: false,
});
