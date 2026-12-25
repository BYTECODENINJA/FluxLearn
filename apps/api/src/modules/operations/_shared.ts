// Small helpers shared by the routers (timetable, leave, admissions
// library, transport, hostel).

import type { Request } from "express";
import type { Types } from "mongoose";
import { Staff, Student, Teacher } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";

export function reqMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

export function pageMeta(page: number, pageSize: number, total: number) {
  return {
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export function audit(req: Request) {
  const ctx = req.ctx!;
  return {
    schoolId: ctx.schoolId,
    actorId: ctx.userId,
    actorRoleAtTime: ctx.role,
  };
}

type Kind = "student" | "teacher" | "staff";

/** "First Last" for people records, keyed by id. Tenant-scoped. */
export async function personNames(
  ctx: TenantContext,
  kind: Kind,
  ids: (Types.ObjectId | null | undefined)[]
): Promise<Map<string, string>> {
  const wanted = ids.filter((i): i is Types.ObjectId => Boolean(i));
  if (wanted.length === 0) return new Map();
  const model =
    kind === "student" ? Student : kind === "teacher" ? Teacher : Staff;
  const rows = await withTenant(model as typeof Student, ctx)
    .find({ _id: { $in: wanted } })
    .select("firstName lastName");
  return new Map(
    rows.map((r) => [r._id.toString(), `${r.firstName} ${r.lastName}`])
  );
}

/** Weekdays (Mon–Fri) from `from` to `to`, inclusive, as UTC midnights. Capped. */
export function schoolDays(from: Date, to: Date, cap = 90): Date[] {
  const out: Date[] = [];
  const d = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())
  );
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  while (d.getTime() <= end && out.length < cap) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(new Date(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
