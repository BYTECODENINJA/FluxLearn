import { Router, type Request } from "express";
import { paramId } from "../../utils/params.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { objectIdParam } from "@fluxlearn/validation/admin";
import { paginationQuery, queryBoolean } from "@fluxlearn/validation/common";
import { AuditLog, Notification, School, User } from "@fluxlearn/db";
import {
  announceSchema,
  type AnnounceInput,
} from "@fluxlearn/validation/admin";
import { loadServerEnv } from "@fluxlearn/config/server";
import { tenantMemberUserIds } from "../../repositories/membership.repo.js";
import { sendEmail } from "../../services/email/index.js";
import { announcementTemplate } from "../../services/email/templates.js";
import { logger } from "../../utils/logger.js";
import { tenantId } from "../../utils/params.js";
import { ok, AppError } from "../../utils/envelope.js";
import { auditLogger } from "../../services/audit.service.js";

export const notificationsRouter: Router = Router();
notificationsRouter.use(requireAuth, generalRateLimit);

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

const listQuery = paginationQuery.extend({
  unreadOnly: queryBoolean.optional(),
});

notificationsRouter.get(
  "/",
  requirePermission("notification:read:own"),
  validate({ query: listQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, unreadOnly } = req.query as unknown as {
        page: number;
        pageSize: number;
        unreadOnly?: boolean;
      };
      const filter: Record<string, unknown> = { userId: ctx.userId };
      if (unreadOnly) filter.readAt = null;
      const skip = (page - 1) * pageSize;
      const [items, total, unread] = await Promise.all([
        Notification.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(pageSize),
        Notification.countDocuments(filter),
        Notification.countDocuments({ userId: ctx.userId, readAt: null }),
      ]);
      res.json(
        ok(
          { items: items.map((d) => d.toJSON()), unread },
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

notificationsRouter.get(
  "/unread-count",
  requirePermission("notification:read:own"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const unread = await Notification.countDocuments({
        userId: ctx.userId,
        readAt: null,
      });
      res.json(ok({ unread }));
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.patch(
  "/:id/read",
  requirePermission("notification:read:own"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const note = await Notification.findOne({ _id: id, userId: ctx.userId });
      if (!note)
        throw new AppError("NOT_FOUND", "Notification not found.", 404);
      if (!note.readAt) {
        note.readAt = new Date();
        await note.save();
      }
      res.json(ok(note.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.post(
  "/mark-all-read",
  requirePermission("notification:read:own"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const result = await Notification.updateMany(
        { userId: ctx.userId, readAt: null },
        { $set: { readAt: new Date() } }
      );
      await auditLogger.log(
        {
          schoolId: ctx.schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "notification.mark_all_read",
          resource: "notification",
          resourceId: null,
          after: { count: result.modifiedCount },
        },
        meta(req)
      );
      res.json(ok({ modified: result.modifiedCount }));
    } catch (err) {
      next(err);
    }
  }
);

// POST /notifications/announce - a notice to everyone in the chosen roles of
// the sender's school: one in-app notification each, and optionally email.
// Email goes out after the response so a large school doesn't block the
// request; failures are logged, never retried silently.
notificationsRouter.post(
  "/announce",
  requireTenant,
  requirePermission("notification:send:tenant"),
  validate({ body: announceSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as AnnounceInput;
      const schoolId = tenantId(ctx);
      const userIds = await tenantMemberUserIds(ctx, body.audience);
      const recipients = await User.find({
        _id: { $in: userIds },
        isActive: true,
        deletedAt: null,
      }).select("email firstName");
      if (recipients.length === 0) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Nobody in the school has the chosen roles yet.",
          400
        );
      }
      await Notification.insertMany(
        recipients.map((u) => ({
          schoolId,
          userId: u._id,
          type: "announcement" as const,
          title: body.title,
          body: body.body,
          link: "/app/notifications",
        }))
      );
      await auditLogger.log(
        {
          schoolId,
          actorId: ctx.userId,
          actorRoleAtTime: ctx.role,
          action: "notification.announce",
          resource: "notification",
          resourceId: null,
          after: {
            title: body.title,
            body: body.body,
            audience: body.audience,
            recipients: recipients.length,
            email: body.sendEmail,
          },
        },
        meta(req)
      );
      res
        .status(201)
        .json(ok({ recipients: recipients.length, email: body.sendEmail }));

      if (body.sendEmail) {
        const school = await School.findById(schoolId).select("name");
        const link = `${loadServerEnv().APP_URL}/app/notifications`;
        for (const u of recipients) {
          try {
            await sendEmail({
              to: u.email,
              ...announcementTemplate(
                u.firstName,
                school?.name ?? "Your school",
                body.title,
                body.body,
                link
              ),
            });
          } catch (err) {
            logger.error(
              { err, userId: u._id.toString() },
              "announcement email failed"
            );
          }
        }
      }
    } catch (err) {
      next(err);
    }
  }
);

// GET /notifications/announcements - what this school has sent, newest first.
notificationsRouter.get(
  "/announcements",
  requireTenant,
  requirePermission("notification:send:tenant"),
  validate({ query: paginationQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize } = req.query as unknown as {
        page: number;
        pageSize: number;
      };
      const filter = {
        schoolId: tenantId(ctx),
        action: "notification.announce",
      };
      const [rows, total] = await Promise.all([
        AuditLog.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize),
        AuditLog.countDocuments(filter),
      ]);
      const senderIds = rows.flatMap((r) => (r.actorId ? [r.actorId] : []));
      const senders = await User.find({ _id: { $in: senderIds } }).select(
        "firstName lastName"
      );
      const senderName = new Map(
        senders.map((u) => [u._id.toString(), `${u.firstName} ${u.lastName}`])
      );
      res.json(
        ok(
          rows.map((r) => {
            const after = (r.after ?? {}) as Record<string, unknown>;
            return {
              _id: r._id.toString(),
              title: String(after.title ?? ""),
              body: String(after.body ?? ""),
              audience: Array.isArray(after.audience)
                ? (after.audience as string[])
                : [],
              recipients:
                typeof after.recipients === "number" ? after.recipients : 0,
              email: after.email === true,
              sentAt: r.createdAt.toISOString(),
              sentBy: r.actorId
                ? (senderName.get(r.actorId.toString()) ?? null)
                : null,
            };
          }),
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
