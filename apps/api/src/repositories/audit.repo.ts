// Read-side queries on the append-only audit log. Writes always go through
// services/audit.service.ts so the append-only guarantee is preserved.

import { AuditLog } from "@fluxlearn/db";
import type { Types } from "mongoose";

export const auditRepo = {
  listForTenant(
    schoolId: Types.ObjectId,
    opts: { limit?: number; cursor?: string } = {}
  ) {
    const query: Record<string, unknown> = { schoolId };
    if (opts.cursor) query._id = { $lt: opts.cursor };
    return AuditLog.find(query)
      .sort({ createdAt: -1 })
      .limit(opts.limit ?? 50);
  },

  listAll(opts: { limit?: number; cursor?: string } = {}) {
    const query: Record<string, unknown> = {};
    if (opts.cursor) query._id = { $lt: opts.cursor };
    return AuditLog.find(query)
      .sort({ createdAt: -1 })
      .limit(opts.limit ?? 50);
  },
};
