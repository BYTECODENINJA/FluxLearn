import { Router, type Request } from "express";
import { Types } from "mongoose";
import { paramId, tenantId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireTenant,
  requirePermission,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createParentSchema,
  updateParentSchema,
  listParentsQuery,
} from "@fluxlearn/validation/people";
import { Parent, Student, User, UserRole, Role } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { hashPassword } from "../../utils/argon.js";
import { ok, AppError } from "../../utils/envelope.js";
import { removeTenantMembership } from "../../repositories/membership.repo.js";
import type { TenantContext } from "../../types/context.js";

// Linked children must be students of this school.
async function assertChildren(
  ctx: TenantContext,
  childIds: string[] | undefined
): Promise<void> {
  if (!childIds || childIds.length === 0) return;
  const ids = Array.from(new Set(childIds));
  const found = await withTenant(Student, ctx).countDocuments({
    _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
  });
  if (found !== ids.length)
    throw new AppError("NOT_FOUND", "Student not found in this school.", 404);
}

import { searchPattern } from "../../utils/regex.js";
import { parentChildren } from "./_overview.js";
import { withDecryptedPii, withListPii } from "./_pil.js";
import { randomBytes } from "node:crypto";
import {
  sendAccountInvite,
  type InviteTarget,
} from "../../services/rbac/account_invite.js";

export const parentsRouter: Router = Router();
parentsRouter.use(requireAuth, requireTenant, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

parentsRouter.get(
  "/",
  requirePermission("parent:read"),
  validate({ query: listParentsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, q } = req.query as unknown as {
        page: number;
        pageSize: number;
        q?: string;
      };
      const skip = (page - 1) * pageSize;
      const filter = q
        ? {
            $or: [
              { firstName: searchPattern(q) },
              { lastName: searchPattern(q) },
            ],
          }
        : {};
      const repo = withTenant(Parent, ctx);
      const [items, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ lastName: 1, firstName: 1 })
          .skip(skip)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      // Name the linked children so the list reads without a lookup per row.
      const childIds = items.flatMap((p) => p.childIds);
      const children =
        childIds.length > 0
          ? await withTenant(Student, ctx)
              .find({ _id: { $in: childIds } })
              .select("firstName lastName admissionNumber")
          : [];
      const childById = new Map(
        children.map((c) => [
          c._id.toString(),
          {
            _id: c._id.toString(),
            name: `${c.firstName} ${c.lastName}`,
            admissionNumber: c.admissionNumber,
          },
        ])
      );
      res.json(
        ok(
          items.map((p) => ({
            ...withListPii(p),
            children: p.childIds
              .map((id) => childById.get(id.toString()))
              .filter((c): c is NonNullable<typeof c> => Boolean(c)),
          })),
          {
            pagination: {
              page,
              pageSize,
              total,
              totalPages: Math.max(1, Math.ceil(total / pageSize)),
            },
          }
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

parentsRouter.get(
  "/:id",
  requirePermission("parent:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const parent = await withTenant(Parent, ctx).findById(
        paramId(req).toString()
      );
      if (!parent) throw new AppError("NOT_FOUND", "Parent not found.", 404);
      res.json(ok(withDecryptedPii(parent)));
    } catch (err) {
      next(err);
    }
  }
);

// GET /parents/:id/overview — profile page: linked children and placement.
parentsRouter.get(
  "/:id/overview",
  requirePermission("parent:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const parent = await withTenant(Parent, ctx).findById(
        paramId(req).toString()
      );
      if (!parent) throw new AppError("NOT_FOUND", "Parent not found.", 404);
      res.json(ok({ children: await parentChildren(ctx, parent._id) }));
    } catch (err) {
      next(err);
    }
  }
);

parentsRouter.post(
  "/",
  requirePermission("parent:create"),
  validate({ body: createParentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as {
        firstName: string;
        lastName: string;
        email?: string;
        relation: "father" | "mother" | "guardian" | "other";
        occupation?: string;
        phone?: string;
        address?: string;
        childIds?: string[];
      };
      await assertChildren(ctx, body.childIds);

      let userId: Types.ObjectId | null = null;
      // Only a sign-in made here needs a set-password email; an existing
      // account already has a way to sign in.
      let invitee: InviteTarget | null = null;
      if (body.email) {
        const lower = body.email.toLowerCase();
        const existing = await User.findOne({ email: lower });
        if (existing) {
          userId = existing._id;
        } else {
          const user = await User.create({
            email: lower,
            passwordHash: await hashPassword(
              randomBytes(24).toString("base64url")
            ),
            firstName: body.firstName,
            lastName: body.lastName,
            isActive: true,
            emailVerifiedAt: null,
          });
          const parentRole = await Role.findOne({
            key: "parent",
            schoolId: ctx.schoolId,
          });
          if (parentRole) {
            await UserRole.create({
              userId: user._id,
              roleId: parentRole._id,
              schoolId: ctx.schoolId,
            });
          }
          userId = user._id;
          invitee = user;
        }
      }

      const childObjectIds = (body.childIds ?? []).map(
        (id) => new Types.ObjectId(id)
      );
      const created = await withTenant(Parent, ctx).create({
        userId,
        firstName: body.firstName,
        lastName: body.lastName,
        relation: body.relation,
        occupation: body.occupation ?? "",
        phone: (body.phone ?? null) as never,
        address: (body.address ?? null) as never,
        childIds: childObjectIds as never,
      });

      // Mirror onto Student.parentIds for the children that were linked.
      if (childObjectIds.length > 0) {
        await Student.updateMany(
          { _id: { $in: childObjectIds }, schoolId: ctx.schoolId },
          { $addToSet: { parentIds: created._id } }
        );
      }

      // Best-effort, like a teacher's invite: the parent is saved either way.
      const invited = invitee
        ? await sendAccountInvite({
            user: invitee,
            roleLabel: "a parent",
            schoolId: tenantId(ctx),
          })
        : null;

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "parent.create",
          resource: "parent",
          resourceId: created._id,
          after: {
            name: `${created.firstName} ${created.lastName}`,
            childCount: childObjectIds.length,
          },
          ...(invited === null
            ? {}
            : { metadata: { inviteEmail: invited ? "sent" : "failed" } }),
        },
        meta(req)
      );
      res.status(201).json(ok(withDecryptedPii(created)));
    } catch (err) {
      next(err);
    }
  }
);

parentsRouter.patch(
  "/:id",
  requirePermission("parent:update"),
  validate({ params: objectIdParam, body: updateParentSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Parent, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Parent not found.", 404);

      const body = req.body as Record<string, unknown> & {
        childIds?: string[];
      };
      const update: Record<string, unknown> = { ...body };
      if (Array.isArray(body.childIds)) {
        await assertChildren(ctx, body.childIds);
        update.childIds = body.childIds.map(
          (s: string) => new Types.ObjectId(s)
        );
      }

      await withTenant(Parent, ctx).updateOne({ _id: id }, { $set: update });

      // Keep Student.parentIds mirrored with Parent.childIds.
      if (Array.isArray(body.childIds)) {
        const next = new Set(body.childIds);
        const removed = before.childIds.filter((c) => !next.has(c.toString()));
        await Promise.all([
          removed.length > 0
            ? withTenant(Student, ctx).updateMany(
                { _id: { $in: removed } },
                { $pull: { parentIds: id } }
              )
            : null,
          next.size > 0
            ? withTenant(Student, ctx).updateMany(
                {
                  _id: {
                    $in: Array.from(next).map((c) => new Types.ObjectId(c)),
                  },
                },
                { $addToSet: { parentIds: id } }
              )
            : null,
        ]);
      }
      const after = await withTenant(Parent, ctx).findById(id.toString());

      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "parent.update",
          resource: "parent",
          resourceId: id,
          before: { name: `${before.firstName} ${before.lastName}` },
          after: after
            ? { name: `${after.firstName} ${after.lastName}` }
            : null,
        },
        meta(req)
      );

      res.json(ok(after ? withDecryptedPii(after) : null));
    } catch (err) {
      next(err);
    }
  }
);

parentsRouter.delete(
  "/:id",
  requirePermission("parent:delete"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(Parent, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Parent not found.", 404);
      await withTenant(Parent, ctx).softDelete({ _id: id });
      await Student.updateMany(
        { schoolId: ctx.schoolId, parentIds: id },
        { $pull: { parentIds: id } }
      );
      const accessRevoked = await removeTenantMembership(
        ctx,
        before.userId,
        "parent"
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "parent.delete",
          resource: "parent",
          resourceId: id,
          before: { name: `${before.firstName} ${before.lastName}` },
          after: { accessRevoked },
        },
        meta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
