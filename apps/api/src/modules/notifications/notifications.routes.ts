// The signed-in member's own notifications (notification:read:own). A user
// only ever sees notifications addressed to their own userId.
//
//   GET /notifications?unreadOnly=&page=&pageSize=

import { Router } from "express";
import { Notification } from "@fluxlearn/db";
import { paginationQuery, queryBoolean } from "@fluxlearn/validation/common";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { ok } from "../../utils/envelope.js";
import { z } from "zod";

const listQuery = paginationQuery.extend({
  unreadOnly: queryBoolean.optional(),
});

export const notificationsRouter: Router = Router();
notificationsRouter.use(requireAuth, generalRateLimit);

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
      const [items, total] = await Promise.all([
        Notification.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(pageSize),
        Notification.countDocuments(filter),
      ]);
      res.json(
        ok(
          { items: items.map((n) => n.toJSON()) },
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
