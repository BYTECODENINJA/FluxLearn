// Read-side joins for the academics + people list views. Every query goes
// through withTenant, so a join can never pull a document from another school.
// These shape responses only — no fields are added to the stored documents.

import type { Types } from "mongoose";
import {
  AcademicYear,
  Class,
  Enrollment,
  Section,
  Teacher,
  type ClassDoc,
  type SectionDoc,
} from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";

export interface PersonRef {
  _id: string;
  name: string;
}

function uniqueIds(
  ids: (Types.ObjectId | null | undefined)[]
): Types.ObjectId[] {
  const seen = new Map<string, Types.ObjectId>();
  for (const id of ids) if (id) seen.set(id.toString(), id);
  return Array.from(seen.values());
}

async function teacherRefs(
  ctx: TenantContext,
  ids: (Types.ObjectId | null | undefined)[]
): Promise<Map<string, PersonRef>> {
  const wanted = uniqueIds(ids);
  if (wanted.length === 0) return new Map();
  const teachers = await withTenant(Teacher, ctx)
    .find({ _id: { $in: wanted } })
    .select("firstName lastName");
  return new Map(
    teachers.map((t) => [
      t._id.toString(),
      { _id: t._id.toString(), name: `${t.firstName} ${t.lastName}` },
    ])
  );
}

// Active enrollments per section, as { sectionId -> count }.
async function activeCountsBySection(
  ctx: TenantContext,
  sectionIds: Types.ObjectId[]
): Promise<Map<string, number>> {
  if (sectionIds.length === 0) return new Map();
  const rows = await withTenant(Enrollment, ctx)
    .find({ sectionId: { $in: sectionIds }, status: "active" })
    .select("sectionId");
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = r.sectionId.toString();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

type ClassLike = Pick<ClassDoc, "_id" | "academicYearId" | "classTeacherId"> & {
  toJSON: () => Record<string, unknown>;
};

export async function enrichClasses(
  ctx: TenantContext,
  classes: ClassLike[]
): Promise<Record<string, unknown>[]> {
  if (classes.length === 0) return [];
  const classIds = classes.map((c) => c._id);
  const [teachers, sections, years] = await Promise.all([
    teacherRefs(
      ctx,
      classes.map((c) => c.classTeacherId)
    ),
    withTenant(Section, ctx)
      .find({ classId: { $in: classIds } })
      .select("classId"),
    withTenant(AcademicYear, ctx)
      .find({ _id: { $in: uniqueIds(classes.map((c) => c.academicYearId)) } })
      .select("name isCurrent"),
  ]);
  const counts = await activeCountsBySection(
    ctx,
    sections.map((s) => s._id)
  );
  const yearById = new Map(years.map((y) => [y._id.toString(), y]));

  return classes.map((c) => {
    const own = sections.filter((s) => s.classId.equals(c._id));
    const studentCount = own.reduce(
      (sum, s) => sum + (counts.get(s._id.toString()) ?? 0),
      0
    );
    const year = yearById.get(c.academicYearId.toString());
    return {
      ...c.toJSON(),
      classTeacher: c.classTeacherId
        ? (teachers.get(c.classTeacherId.toString()) ?? null)
        : null,
      academicYear: year
        ? {
            _id: year._id.toString(),
            name: year.name,
            isCurrent: year.isCurrent,
          }
        : null,
      sectionCount: own.length,
      studentCount,
    };
  });
}

type SectionLike = Pick<SectionDoc, "_id" | "classId" | "teacherId"> & {
  toJSON: () => Record<string, unknown>;
};

export async function enrichSections(
  ctx: TenantContext,
  sections: SectionLike[]
): Promise<Record<string, unknown>[]> {
  if (sections.length === 0) return [];
  const [teachers, classes, counts] = await Promise.all([
    teacherRefs(
      ctx,
      sections.map((s) => s.teacherId)
    ),
    withTenant(Class, ctx)
      .find({ _id: { $in: uniqueIds(sections.map((s) => s.classId)) } })
      .select("name academicYearId"),
    activeCountsBySection(
      ctx,
      sections.map((s) => s._id)
    ),
  ]);
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));
  return sections.map((s) => {
    const cls = classById.get(s.classId.toString());
    return {
      ...s.toJSON(),
      teacher: s.teacherId
        ? (teachers.get(s.teacherId.toString()) ?? null)
        : null,
      className: cls?.name ?? null,
      academicYearId: cls?.academicYearId.toString() ?? null,
      enrolledCount: counts.get(s._id.toString()) ?? 0,
    };
  });
}

export interface CurrentEnrollment {
  _id: string;
  academicYearId: string;
  sectionId: string;
  sectionName: string | null;
  classId: string | null;
  className: string | null;
  rollNumber: string | null;
}

// One active enrollment per student. When a student has several (e.g. an old
// year was never closed), the one in the current academic year wins, then the
// most recent.
export async function currentEnrollments(
  ctx: TenantContext,
  studentIds: Types.ObjectId[]
): Promise<Map<string, CurrentEnrollment>> {
  if (studentIds.length === 0) return new Map();
  const [enrollments, currentYear] = await Promise.all([
    withTenant(Enrollment, ctx)
      .find({ studentId: { $in: studentIds }, status: "active" })
      .sort({ enrolledAt: -1 }),
    withTenant(AcademicYear, ctx).findOne({ isCurrent: true }).select("_id"),
  ]);
  if (enrollments.length === 0) return new Map();

  const sections = await withTenant(Section, ctx)
    .find({ _id: { $in: uniqueIds(enrollments.map((e) => e.sectionId)) } })
    .select("name classId");
  const sectionById = new Map(sections.map((s) => [s._id.toString(), s]));
  const classes = await withTenant(Class, ctx)
    .find({ _id: { $in: uniqueIds(sections.map((s) => s.classId)) } })
    .select("name");
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));

  const currentId = currentYear?._id.toString() ?? null;
  const out = new Map<string, CurrentEnrollment>();
  // `enrollments` is newest-first, so the first hit per student is the most
  // recent; a later hit only replaces it when it is in the current year.
  for (const e of enrollments) {
    const key = e.studentId.toString();
    const existing = out.get(key);
    if (existing) {
      const inCurrentYear =
        currentId !== null && e.academicYearId.toString() === currentId;
      if (!inCurrentYear || existing.academicYearId === currentId) continue;
    }
    const section = sectionById.get(e.sectionId.toString());
    const cls = section ? classById.get(section.classId.toString()) : undefined;
    out.set(key, {
      _id: e._id.toString(),
      academicYearId: e.academicYearId.toString(),
      sectionId: e.sectionId.toString(),
      sectionName: section?.name ?? null,
      classId: section?.classId.toString() ?? null,
      className: cls?.name ?? null,
      rollNumber: e.rollNumber,
    });
  }
  return out;
}

// Classes and sections each teacher leads, for the teachers list.
export async function teacherAssignments(
  ctx: TenantContext,
  teacherIds: Types.ObjectId[]
): Promise<Map<string, { classes: string[]; sections: string[] }>> {
  const out = new Map<string, { classes: string[]; sections: string[] }>();
  if (teacherIds.length === 0) return out;
  const [classes, sections] = await Promise.all([
    withTenant(Class, ctx)
      .find({ classTeacherId: { $in: teacherIds } })
      .select("name classTeacherId"),
    withTenant(Section, ctx)
      .find({ teacherId: { $in: teacherIds } })
      .select("name classId teacherId"),
  ]);
  const parentClasses = await withTenant(Class, ctx)
    .find({ _id: { $in: uniqueIds(sections.map((s) => s.classId)) } })
    .select("name");
  const parentName = new Map(
    parentClasses.map((c) => [c._id.toString(), c.name])
  );
  const slot = (id: string) => {
    let entry = out.get(id);
    if (!entry) {
      entry = { classes: [], sections: [] };
      out.set(id, entry);
    }
    return entry;
  };
  for (const c of classes) {
    if (c.classTeacherId)
      slot(c.classTeacherId.toString()).classes.push(c.name);
  }
  for (const s of sections) {
    if (!s.teacherId) continue;
    const className = parentName.get(s.classId.toString());
    const label = className ? `${className} · ${s.name}` : s.name;
    slot(s.teacherId.toString()).sections.push(label);
  }
  return out;
}
