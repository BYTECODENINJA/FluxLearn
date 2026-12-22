// "Own classes" resolution for teachers. permissions like
// `attendance:read:own_classes` use this to restrict reads.
//
// A teacher's "own" section is one where:
// - Section.teacherId == this teacher, OR
// - Class.classTeacherId == this teacher (homeroom of the parent class).

import { Types } from "mongoose";
import { Teacher, Section, Class } from "@fluxlearn/db";
import type { TenantContext } from "../../types/context.js";

export async function resolveOwnSectionIds(
  ctx: TenantContext
): Promise<Types.ObjectId[]> {
  if (!ctx.schoolId) return [];
  const teacher = await Teacher.findOne({
    schoolId: ctx.schoolId,
    userId: ctx.userId,
    deletedAt: null,
  });
  if (!teacher) return [];

  const [ownSections, homeroomClasses] = await Promise.all([
    Section.find({
      schoolId: ctx.schoolId,
      teacherId: teacher._id,
      deletedAt: null,
    }).select("_id"),
    Class.find({
      schoolId: ctx.schoolId,
      classTeacherId: teacher._id,
      deletedAt: null,
    }).select("_id"),
  ]);

  const sectionIds = new Set<string>(ownSections.map((s) => s._id.toString()));
  if (homeroomClasses.length > 0) {
    const cls = await Section.find({
      schoolId: ctx.schoolId,
      classId: { $in: homeroomClasses.map((c) => c._id) },
      deletedAt: null,
    }).select("_id");
    for (const s of cls) sectionIds.add(s._id.toString());
  }
  return Array.from(sectionIds).map((id) => new Types.ObjectId(id));
}

// Returns true when the actor either has the wide permission, or holds the
// scoped permission AND the section is in their own list.
export async function canActOnSection(
  ctx: TenantContext,
  sectionId: Types.ObjectId,
  widePerm: string,
  ownPerm: string
): Promise<boolean> {
  if (ctx.permissions.has(widePerm as never)) return true;
  if (!ctx.permissions.has(ownPerm as never)) return false;
  const own = await resolveOwnSectionIds(ctx);
  return own.some((id) => id.equals(sectionId));
}
