import type { Request, Response, NextFunction } from "express";
import { paramId } from "../../utils/params.js";
import { ok } from "../../utils/envelope.js";
import * as service from "./schools.service.js";
import * as adminService from "./schools.admin.service.js";

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

export async function signup(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.signup(
      req.body as Parameters<typeof service.signup>[0],
      meta(req)
    );
    res.status(202).json(
      ok({
        school: {
          id: result.school._id.toString(),
          name: result.school.name,
          status: result.school.status,
        },
        admin: {
          id: result.adminUser._id.toString(),
          email: result.adminUser.email,
        },
        message:
          "Your application has been received. We've also sent a verification email - please confirm your address while we review.",
      })
    );
  } catch (err) {
    next(err);
  }
}

export async function quickSignup(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const result = await service.quickSignup(
      req.body as Parameters<typeof service.quickSignup>[0],
      { userId: req.ctx.userId, meta: meta(req) }
    );
    res.status(202).json(
      ok({
        school: {
          id: result.school._id.toString(),
          name: result.school.name,
          status: result.school.status,
        },
        owner: { id: result.owner._id.toString(), email: result.owner.email },
        message:
          "Your school application has been received. A fluxlearn admin will review it shortly.",
      })
    );
  } catch (err) {
    next(err);
  }
}

export async function listPending(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const schools = await service.listPendingSchools();
    res.status(200).json(ok(schools.map((s) => s.toJSON())));
  } catch (err) {
    next(err);
  }
}

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const school = await service.approveSchool(id, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res.status(200).json(ok(school.toJSON()));
  } catch (err) {
    next(err);
  }
}

export async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const { reason } = req.body as { reason: string };
    const school = await service.rejectSchool(id, reason, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res.status(200).json(ok(school.toJSON()));
  } catch (err) {
    next(err);
  }
}

export async function listAll(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = req.query as { status?: string };
    const schools = await service.listAllSchools({ status });
    res.status(200).json(ok(schools.map((s) => s.toJSON())));
  } catch (err) {
    next(err);
  }
}

export async function suspend(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const id = paramId(req);
    const { reason } = req.body as { reason: string };
    const school = await service.suspendSchool(id, reason, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res.status(200).json(ok(school.toJSON()));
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
    const school = await service.reactivateSchool(id, {
      userId: req.ctx.userId,
      meta: meta(req),
    });
    res.status(200).json(ok(school.toJSON()));
  } catch (err) {
    next(err);
  }
}

export async function mine(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const data = await service.getOwnedSchool(req.ctx.userId);
    res.status(200).json(ok(data));
  } catch (err) {
    next(err);
  }
}

export async function detail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = paramId(req);
    const result = await service.getSchoolDetail(id);
    res.status(200).json(ok(result));
  } catch (err) {
    next(err);
  }
}

export async function createBySuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.ctx) throw new Error("requireAuth missing");
    const result = await adminService.createSchoolBySuperAdmin(
      req.body as Parameters<typeof adminService.createSchoolBySuperAdmin>[0],
      { userId: req.ctx.userId, meta: meta(req) }
    );
    res.status(201).json(
      ok({
        school: {
          id: result.school._id.toString(),
          name: result.school.name,
          status: result.school.status,
        },
        owner: {
          id: result.owner._id.toString(),
          email: result.owner.email,
        },
      })
    );
  } catch (err) {
    next(err);
  }
}

export async function stats(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.getPlatformStats();
    res.status(200).json(ok(result));
  } catch (err) {
    next(err);
  }
}
