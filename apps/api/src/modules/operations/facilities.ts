import type { Types } from "mongoose";
import { Student } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { currentEnrollments } from "../academics/_enrich.js";

export async function studentRows(ctx: TenantContext, ids: Types.ObjectId[]) {
  const [students, placements] = await Promise.all([
    withTenant(Student, ctx)
      .find({ _id: { $in: ids } })
      .select("firstName lastName admissionNumber"),
    currentEnrollments(ctx, ids),
  ]);
  return new Map(
    students.map((s) => {
      const p = placements.get(s._id.toString());
      return [
        s._id.toString(),
        {
          studentId: s._id.toString(),
          name: `${s.firstName} ${s.lastName}`,
          admissionNumber: s.admissionNumber,
          placement: p ? `${p.className ?? ""} · ${p.sectionName ?? ""}` : null,
        },
      ];
    })
  );
}
