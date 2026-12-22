// Who may read which part of one student's record.:
//   - admins / principals / accountants read school-wide (':all', ':tenant'),
//   - teachers read students enrolled in their own sections (':own_classes'),
//   - students read their own record, parents their linked children's.
//
// Links come from the people records: Student.userId is the student's own
// login, Student.parentIds + Parent.userId is a parent's. Every lookup is
// filtered by the caller's schoolId.

import type { Types } from "mongoose";
import { Enrollment, Parent, Staff, Student, Teacher } from "@fluxlearn/db";
import type { Permision } from "@fluxlearn/types/Permission";
import type { TenantContext } from "../../types/context.js";
import { resolveOwnSectionIds } from "./teacher_scope.js";

export type RemarkVisibility = "private" | "parent" | "public";

export interface MemberLinks {
  studentId: Types.ObjectId | null;
  parentId: Types.ObjectId | null;
  teacherId: Types.ObjectId | null;
  staffId: Types.ObjectId | null;
}

/** The people records that belong to the signed-in user in this school. */
export async function resolveMemberLinks(
  ctx: TenantContext
): Promise<MemberLinks> {
  if (!ctx.schoolId)
    return { studentId: null, parentId: null, teacherId: null, staffId: null };
  const filter = {
    schoolId: ctx.schoolId,
    userId: ctx.userId,
    deletedAt: null,
  };
  const [student, parent, teacher, staff] = await Promise.all([
    Student.findOne(filter).select("_id"),
    Parent.findOne(filter).select("_id"),
    Teacher.findOne(filter).select("_id"),
    Staff.findOne(filter).select("_id"),
  ]);
  return {
    studentId: student?._id ?? null,
    parentId: parent?._id ?? null,
    teacherId: teacher?._id ?? null,
    staffId: staff?._id ?? null,
  };
}

/** Students the user is linked to: themself, and their children as a parent. */
export async function linkedStudentIds(
  ctx: TenantContext,
  links?: MemberLinks
): Promise<{ self: Types.ObjectId | null; children: Types.ObjectId[] }> {
  const l = links ?? (await resolveMemberLinks(ctx));
  let children: Types.ObjectId[] = [];
  if (l.parentId && ctx.schoolId) {
    const rows = await Student.find({
      schoolId: ctx.schoolId,
      parentIds: l.parentId,
      deletedAt: null,
    }).select("_id");
    children = rows.map((r) => r._id);
  }
  return { self: l.studentId, children };
}

/** Student ids actively enrolled in any of the teacher's own sections. */
export async function ownSectionStudentIds(
  ctx: TenantContext
): Promise<Types.ObjectId[]> {
  if (!ctx.schoolId) return [];
  const sectionIds = await resolveOwnSectionIds(ctx);
  if (sectionIds.length === 0) return [];
  const rows = await Enrollment.find({
    schoolId: ctx.schoolId,
    sectionId: { $in: sectionIds },
    status: "active",
    deletedAt: null,
  }).select("studentId");
  return rows.map((r) => r.studentId);
}

export interface StudentAccess {
  relation: "school" | "teacher" | "self" | "child" | null;
  profile: boolean;
  attendance: boolean;
  grades: boolean;
  /** Remark visibilities the caller may read; empty = none. */
  remarks: RemarkVisibility[];
  fees: boolean;
  /** May start an online payment for this student's invoices. */
  pay: boolean;
}

const NONE: StudentAccess = {
  relation: null,
  profile: false,
  attendance: false,
  grades: false,
  remarks: [],
  fees: false,
  pay: false,
};

type PermissionCheck = (p: Permision) => boolean;

/**
 * The access rules, separated from the lookups so they can be tested on their
 * own. `isSelf` / `isChild` come from the people links, `teaches` from the
 * teacher's own sections.
 */
export function decideStudentAccess(
  has: PermissionCheck,
  rel: { isSelf: boolean; isChild: boolean; teaches: boolean }
): StudentAccess {
  const { isSelf, isChild, teaches } = rel;
  const isLinked = isSelf || isChild;

  const attendance =
    has("attendance:read:all") ||
    (has("attendance:read:own_classes") && (teaches || isLinked));
  const grades =
    has("grade:read:all") ||
    (has("grade:read:own_classes") && (teaches || isLinked));

  let remarks: RemarkVisibility[] = [];
  if (has("remark:read:all") || (has("remark:read:own_classes") && teaches)) {
    remarks = ["private", "parent", "public"];
  } else if (isChild) {
    remarks = ["parent", "public"];
  } else if (isSelf) {
    remarks = ["public"];
  }

  const fees = has("fee:read:tenant") || (has("fee:read:own") && isLinked);
  const pay = has("fee:collect") || (has("fee:read:own") && isLinked);
  const profile = has("student:read") || isLinked;

  const relation: StudentAccess["relation"] = isSelf
    ? "self"
    : isChild
      ? "child"
      : teaches
        ? "teacher"
        : has("student:read")
          ? "school"
          : null;

  return { relation, profile, attendance, grades, remarks, fees, pay };
}

export async function studentAccess(
  ctx: TenantContext,
  studentId: Types.ObjectId
): Promise<StudentAccess> {
  if (!ctx.schoolId) return NONE;
  const has: PermissionCheck = (p) => ctx.permissions.has(p);

  const linked = await linkedStudentIds(ctx);
  const isSelf = linked.self?.equals(studentId) ?? false;
  const isChild = linked.children.some((c) => c.equals(studentId));

  const teacherScoped =
    has("attendance:read:own_classes") ||
    has("grade:read:own_classes") ||
    has("remark:read:own_classes");
  const teaches =
    teacherScoped && !isSelf && !isChild
      ? (await ownSectionStudentIds(ctx)).some((s) => s.equals(studentId))
      : false;

  return decideStudentAccess(has, { isSelf, isChild, teaches });
}
