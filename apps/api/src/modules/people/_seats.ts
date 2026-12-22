// Section seats. `Section.capacity` 0 means "no limit" (the section form says
// so); any other value caps the number of active enrollments. Every path that
// seats a student — enrollments, admissions — goes through this one check.

import { Enrollment, type SectionDoc } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { AppError } from "../../utils/envelope.js";

export async function assertSeatAvailable(
  ctx: TenantContext,
  section: Pick<SectionDoc, "_id" | "name" | "capacity">
): Promise<void> {
  if (!section.capacity) return;
  const taken = await withTenant(Enrollment, ctx).countDocuments({
    sectionId: section._id,
    status: "active",
  });
  if (taken >= section.capacity) {
    throw new AppError(
      "CONFLICT",
      `Section ${section.name} is full (${taken}/${section.capacity}). Raise its capacity or pick another section.`,
      409
    );
  }
}
