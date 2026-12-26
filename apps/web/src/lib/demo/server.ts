// In-browser stand-in for the school-data API, used while demo mode is on.
// It mirrors the real routes: same paths, same envelope and document shapes,
// the same shared Zod schemas for validation, and the same rules (capacity,
// academic-year match, delete guards, tenant references, duplicate keys).
// Nothing here reaches the server - demo edits vanish on reload or toggle.

import type { ZodTypeAny, z } from "zod";
import {
  createAcademicYearSchema,
  updateAcademicYearSchema,
  createSubjectSchema,
  updateSubjectSchema,
  createClassSchema,
  updateClassSchema,
  createSectionSchema,
  updateSectionSchema,
  listClassesQuery,
  listSectionsQuery,
  listSubjectsQuery,
  listAcademicYearsQuery,
} from "@fluxlearn/validation/academics";
import {
  createTeacherSchema,
  updateTeacherSchema,
  createStudentSchema,
  updateStudentSchema,
  createParentSchema,
  updateParentSchema,
  createStaffSchema,
  updateStaffSchema,
  enrollStudentSchema,
  updateEnrollmentSchema,
  listStudentsQuery,
  listTeachersQuery,
  listParentsQuery,
  listStaffQuery,
  listEnrollmentsQuery,
} from "@fluxlearn/validation/people";
import {
  listAttendanceQuery,
  bulkMarkAttendanceSchema,
  attendanceSummaryQuery,
  attendanceHistoryQuery,
  listStaffAttendanceQuery,
  bulkMarkStaffAttendanceSchema,
} from "@fluxlearn/validation/attendance";
import {
  createExamSchema,
  updateExamSchema,
  listExamsQuery,
  bulkEnterGradesSchema,
  listGradesQuery,
  createRemarkSchema,
  listRemarksQuery,
} from "@fluxlearn/validation/gradebook";
import { ApiError } from "../api_client";
import { SAMPLE_SUMMARY } from "../sample_data";
import {
  DEMO_ACTOR_ID,
  DEMO_SCHOOL_ID,
  letterFor,
  oid,
  seedDemoDb,
  startOfDayIso,
  type AttendanceStatus,
  type BaseDoc,
  type ClassDoc,
  type DemoDb,
  type EnrollmentDoc,
  type SectionDoc,
  type StudentDoc,
  type TeacherDoc,
} from "./db";

let db: DemoDb = seedDemoDb();

/** Fresh demo school - called each time demo mode is switched on. */
export function resetDemoDb(): void {
  db = seedDemoDb();
}

export interface DemoResponse {
  status: number;
  data: unknown;
  meta?: Record<string, unknown>;
}

type Query = Record<string, string>;

// ─── helpers ───────────────────────────────────────────────────────────

function fail(
  status: number,
  code: string,
  message: string,
  details?: unknown
): never {
  throw new ApiError(status, code, message, details);
}
const notFound = (what: string): never =>
  fail(404, "NOT_FOUND", `${what} not found.`);
const conflict = (message: string): never => fail(409, "CONFLICT", message);

function parse<S extends ZodTypeAny>(
  schema: S,
  input: unknown,
  where: string
): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    fail(400, "VALIDATION_ERROR", `Invalid ${where}.`, result.error.flatten());
  }
  return result.data as z.infer<S>;
}

function now(): string {
  return new Date().toISOString();
}

function newBase(tag: number): BaseDoc {
  const t = now();
  return {
    _id: oid(tag, 0x100000 + db.nextId++),
    schoolId: DEMO_SCHOOL_ID,
    createdAt: t,
    updatedAt: t,
    createdBy: DEMO_ACTOR_ID,
    updatedBy: DEMO_ACTOR_ID,
    deletedAt: null,
  };
}

function live<T extends BaseDoc>(rows: T[]): T[] {
  return rows.filter((r) => r.deletedAt === null);
}

function byId<T extends BaseDoc>(
  rows: T[],
  id: string | null | undefined
): T | undefined {
  if (!id) return undefined;
  return rows.find((r) => r._id === id && r.deletedAt === null);
}

function touch<T extends BaseDoc>(doc: T, patch: Partial<T>): T {
  Object.assign(doc, patch, { updatedAt: now(), updatedBy: DEMO_ACTOR_ID });
  return doc;
}

function softDelete(doc: BaseDoc): void {
  doc.deletedAt = now();
  doc.updatedAt = doc.deletedAt;
}

// Zod output carries Date objects; stored documents hold ISO strings.
type IsoDates<T> = {
  [K in keyof T]: Exclude<T[K], Date> | (Date extends T[K] ? string : never);
};
function iso<T extends object>(value: T): IsoDates<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value))
    out[k] = v instanceof Date ? v.toISOString() : v;
  return out as IsoDates<T>;
}

function matches(
  q: string | undefined,
  ...fields: (string | null | undefined)[]
): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some((f) => f?.toLowerCase().includes(needle));
}

function paginate<T>(
  rows: T[],
  query: { page: number; pageSize: number }
): DemoResponse {
  const { page, pageSize } = query;
  const start = (page - 1) * pageSize;
  return {
    status: 200,
    data: rows.slice(start, start + pageSize),
    meta: {
      pagination: {
        page,
        pageSize,
        total: rows.length,
        totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
      },
    },
  };
}

const ok = (data: unknown, status = 200): DemoResponse => ({ status, data });
const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });
const byPerson = (
  a: { lastName: string; firstName: string },
  b: { lastName: string; firstName: string }
) =>
  a.lastName.localeCompare(b.lastName) ||
  a.firstName.localeCompare(b.firstName);

function personRef(t: TeacherDoc | undefined) {
  return t ? { _id: t._id, name: `${t.firstName} ${t.lastName}` } : null;
}

// List views drop DOB + address (PII), like the API's withListPii.
function listPii<
  T extends { dateOfBirth?: string | null; address?: string | null },
>(doc: T) {
  const { dateOfBirth: _dob, address: _address, ...rest } = doc;
  return rest;
}

function currentYearId(): string | null {
  return live(db.academicYears).find((y) => y.isCurrent)?._id ?? null;
}

function activeEnrollments(): EnrollmentDoc[] {
  return live(db.enrollments).filter((e) => e.status === "active");
}
function enrolledIn(sectionId: string): number {
  return activeEnrollments().filter((e) => e.sectionId === sectionId).length;
}

// ─── enrichment (mirrors apps/api/src/modules/academics/_enrich.ts) ────

function enrichClass(c: ClassDoc) {
  const year = byId(db.academicYears, c.academicYearId);
  const sections = live(db.sections).filter((s) => s.classId === c._id);
  return {
    ...c,
    classTeacher: personRef(byId(db.teachers, c.classTeacherId)),
    academicYear: year
      ? { _id: year._id, name: year.name, isCurrent: year.isCurrent }
      : null,
    sectionCount: sections.length,
    studentCount: sections.reduce((sum, s) => sum + enrolledIn(s._id), 0),
  };
}

function enrichSection(s: SectionDoc) {
  const cls = byId(db.classes, s.classId);
  return {
    ...s,
    teacher: personRef(byId(db.teachers, s.teacherId)),
    className: cls?.name ?? null,
    academicYearId: cls?.academicYearId ?? null,
    enrolledCount: enrolledIn(s._id),
  };
}

function currentEnrollment(studentId: string) {
  const mine = activeEnrollments()
    .filter((e) => e.studentId === studentId)
    .sort((a, b) => b.enrolledAt.localeCompare(a.enrolledAt));
  const yearId = currentYearId();
  const e = mine.find((m) => m.academicYearId === yearId) ?? mine[0];
  if (!e) return null;
  const section = byId(db.sections, e.sectionId);
  const cls = section ? byId(db.classes, section.classId) : undefined;
  return {
    _id: e._id,
    academicYearId: e.academicYearId,
    sectionId: e.sectionId,
    sectionName: section?.name ?? null,
    classId: section?.classId ?? null,
    className: cls?.name ?? null,
    rollNumber: e.rollNumber,
  };
}

function teacherAssignments(teacherId: string) {
  return {
    classes: live(db.classes)
      .filter((c) => c.classTeacherId === teacherId)
      .map((c) => c.name),
    sections: live(db.sections)
      .filter((s) => s.teacherId === teacherId)
      .map((s) =>
        `${byId(db.classes, s.classId)?.name ?? ""} · ${s.name}`.replace(
          /^ · /u,
          ""
        )
      ),
  };
}

function assertTeacher(id: string | null | undefined): void {
  if (id && !byId(db.teachers, id)) notFound("Teacher");
}
function assertSubjects(ids: string[] | undefined): void {
  for (const id of ids ?? []) if (!byId(db.subjects, id)) notFound("Subject");
}
function assertSeat(section: SectionDoc): void {
  if (!section.capacity) return;
  const taken = enrolledIn(section._id);
  if (taken >= section.capacity) {
    conflict(
      `Section ${section.name} is full (${taken}/${section.capacity}). Raise its capacity or pick another section.`
    );
  }
}
function assertSectionInYear(
  section: SectionDoc,
  academicYearId: string
): void {
  const cls = byId(db.classes, section.classId);
  if (!cls) notFound("Class");
  if (cls!.academicYearId !== academicYearId) {
    fail(
      400,
      "VALIDATION_ERROR",
      "That section belongs to a class in a different academic year."
    );
  }
}
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

// ─── route handlers ────────────────────────────────────────────────────

function academicYears(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listAcademicYearsQuery, q, "query string");
    const rows = live(db.academicYears).sort((a, b) =>
      b.startDate.localeCompare(a.startDate)
    );
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = iso(parse(createAcademicYearSchema, body, "request body"));
    if (live(db.academicYears).some((y) => y.name === input.name)) {
      conflict("Another record already uses this name.");
    }
    if (input.isCurrent) for (const y of db.academicYears) y.isCurrent = false;
    const doc = {
      ...newBase(0xa1),
      ...input,
      isCurrent: input.isCurrent ?? false,
    };
    db.academicYears.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.academicYears, id) ?? notFound("Academic year");
  if (method === "PATCH") {
    const input = iso(parse(updateAcademicYearSchema, body, "request body"));
    if (input.isCurrent)
      for (const y of db.academicYears)
        if (y._id !== doc._id) y.isCurrent = false;
    return ok(touch(doc, input));
  }
  if (method === "DELETE") {
    const classes = live(db.classes).filter(
      (c) => c.academicYearId === doc._id
    ).length;
    if (classes > 0) {
      conflict(
        `${plural(classes, "class uses", "classes use")} this academic year. Delete or move them first.`
      );
    }
    softDelete(doc);
    return ok(undefined, 204);
  }
  return null;
}

function subjects(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listSubjectsQuery, q, "query string");
    const rows = live(db.subjects)
      .filter((s) => matches(query.q, s.name, s.code))
      .sort(byName);
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = parse(createSubjectSchema, body, "request body");
    if (
      live(db.subjects).some(
        (s) => s.code.toLowerCase() === input.code.toLowerCase()
      )
    ) {
      conflict("Another record already uses this code.");
    }
    const doc = {
      ...newBase(0xb1),
      ...input,
      description: input.description ?? "",
    };
    db.subjects.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.subjects, id) ?? notFound("Subject");
  if (method === "PATCH")
    return ok(touch(doc, parse(updateSubjectSchema, body, "request body")));
  if (method === "DELETE") {
    softDelete(doc);
    for (const c of db.classes)
      c.subjectIds = c.subjectIds.filter((s) => s !== doc._id);
    for (const t of db.teachers)
      t.subjectIds = t.subjectIds.filter((s) => s !== doc._id);
    return ok(undefined, 204);
  }
  return null;
}

function classes(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listClassesQuery, q, "query string");
    const rows = live(db.classes)
      .filter(
        (c) =>
          !query.academicYearId || c.academicYearId === query.academicYearId
      )
      .sort(byName)
      .map(enrichClass);
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = parse(createClassSchema, body, "request body");
    if (!byId(db.academicYears, input.academicYearId))
      notFound("Academic year");
    assertTeacher(input.classTeacherId);
    assertSubjects(input.subjectIds);
    if (
      live(db.classes).some(
        (c) =>
          c.academicYearId === input.academicYearId && c.name === input.name
      )
    ) {
      conflict("Another record already uses this name.");
    }
    const doc: ClassDoc = {
      ...newBase(0xd1),
      academicYearId: input.academicYearId,
      name: input.name,
      description: input.description ?? "",
      classTeacherId: input.classTeacherId ?? null,
      subjectIds: input.subjectIds ?? [],
    };
    db.classes.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.classes, id) ?? notFound("Class");
  if (method === "GET") return ok(enrichClass(doc));
  if (method === "PATCH") {
    const input = parse(updateClassSchema, body, "request body");
    if (input.academicYearId && !byId(db.academicYears, input.academicYearId))
      notFound("Academic year");
    assertTeacher(input.classTeacherId);
    assertSubjects(input.subjectIds);
    return ok(touch(doc, input as Partial<ClassDoc>));
  }
  if (method === "DELETE") {
    const count = live(db.sections).filter((s) => s.classId === doc._id).length;
    if (count > 0) {
      conflict(
        `This class still has ${plural(count, "section", "sections")}. Delete them first.`
      );
    }
    softDelete(doc);
    return ok(undefined, 204);
  }
  return null;
}

function sections(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listSectionsQuery, q, "query string");
    const rows = live(db.sections)
      .filter((s) => !query.classId || s.classId === query.classId)
      .sort(byName)
      .map(enrichSection);
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = parse(createSectionSchema, body, "request body");
    if (!byId(db.classes, input.classId)) notFound("Class");
    assertTeacher(input.teacherId);
    if (
      live(db.sections).some(
        (s) => s.classId === input.classId && s.name === input.name
      )
    ) {
      conflict("Another record already uses this name.");
    }
    const doc: SectionDoc = {
      ...newBase(0xe1),
      classId: input.classId,
      name: input.name,
      capacity: input.capacity ?? 40,
      teacherId: input.teacherId ?? null,
    };
    db.sections.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.sections, id) ?? notFound("Section");
  if (method === "GET") return ok(enrichSection(doc));
  if (method === "PATCH") {
    const input = parse(updateSectionSchema, body, "request body");
    if (input.classId && !byId(db.classes, input.classId)) notFound("Class");
    assertTeacher(input.teacherId);
    return ok(touch(doc, input as Partial<SectionDoc>));
  }
  if (method === "DELETE") {
    const enrolled = enrolledIn(doc._id);
    if (enrolled > 0) {
      conflict(
        `${plural(enrolled, "student is", "students are")} enrolled in this section. Move or withdraw them first.`
      );
    }
    softDelete(doc);
    return ok(undefined, 204);
  }
  return null;
}

function teachers(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listTeachersQuery, q, "query string");
    const rows = live(db.teachers)
      .filter((t) => matches(query.q, t.firstName, t.lastName, t.employeeId))
      .sort(byPerson)
      .map((t) => ({ ...listPii(t), assignments: teacherAssignments(t._id) }));
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = iso(parse(createTeacherSchema, body, "request body"));
    assertSubjects(input.subjectIds);
    if (db.emails.has(input.email))
      conflict("A user with this email already exists.");
    if (live(db.teachers).some((t) => t.employeeId === input.employeeId)) {
      conflict("Another record already uses this employee ID.");
    }
    db.emails.add(input.email);
    const { email: _email, ...rest } = input;
    const doc: TeacherDoc = {
      ...newBase(0xc1),
      userId: oid(0xc9, 0x100000 + db.nextId++),
      phone: null,
      dateOfBirth: null,
      address: null,
      joinedAt: null,
      ...rest,
      qualification: rest.qualification ?? "",
      subjectIds: rest.subjectIds ?? [],
    } as TeacherDoc;
    db.teachers.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.teachers, id) ?? notFound("Teacher");
  if (method === "GET") return ok(doc);
  if (method === "PATCH") {
    const input = iso(parse(updateTeacherSchema, body, "request body"));
    assertSubjects(input.subjectIds);
    return ok(touch(doc, input as Partial<TeacherDoc>));
  }
  if (method === "DELETE") {
    softDelete(doc);
    for (const c of db.classes)
      if (c.classTeacherId === doc._id) c.classTeacherId = null;
    for (const s of db.sections)
      if (s.teacherId === doc._id) s.teacherId = null;
    return ok(undefined, 204);
  }
  return null;
}

function students(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listStudentsQuery, q, "query string");
    let rows = live(db.students).filter((s) =>
      matches(query.q, s.firstName, s.lastName, s.admissionNumber)
    );
    if (query.sectionId || query.classId) {
      const sectionIds = query.sectionId
        ? [query.sectionId]
        : live(db.sections)
            .filter((s) => s.classId === query.classId)
            .map((s) => s._id);
      const ids = new Set(
        activeEnrollments()
          .filter(
            (e) =>
              sectionIds.includes(e.sectionId) &&
              (!query.academicYearId ||
                e.academicYearId === query.academicYearId)
          )
          .map((e) => e.studentId)
      );
      rows = rows.filter((s) => ids.has(s._id));
    }
    return paginate(
      rows
        .sort(byPerson)
        .map((s) => ({ ...listPii(s), enrollment: currentEnrollment(s._id) })),
      query
    );
  }
  if (method === "POST" && !id) {
    const input = iso(parse(createStudentSchema, body, "request body"));
    if (
      live(db.students).some((s) => s.admissionNumber === input.admissionNumber)
    ) {
      conflict("Another record already uses this admission number.");
    }
    const doc: StudentDoc = {
      ...newBase(0xf1),
      phone: null,
      dateOfBirth: null,
      address: null,
      ...input,
      gender: input.gender ?? "unspecified",
      parentIds: input.parentIds ?? [],
    } as StudentDoc;
    db.students.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.students, id) ?? notFound("Student");
  if (method === "GET") return ok(doc);
  if (method === "PATCH") {
    const input = iso(parse(updateStudentSchema, body, "request body"));
    if (
      input.admissionNumber &&
      live(db.students).some(
        (s) => s._id !== doc._id && s.admissionNumber === input.admissionNumber
      )
    ) {
      conflict("Another record already uses this admission number.");
    }
    return ok(touch(doc, input as Partial<StudentDoc>));
  }
  if (method === "DELETE") {
    softDelete(doc);
    for (const e of activeEnrollments()) {
      if (e.studentId === doc._id)
        touch(e, { status: "withdrawn", endedAt: now() });
    }
    return ok(undefined, 204);
  }
  return null;
}

function parents(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listParentsQuery, q, "query string");
    const rows = live(db.parents)
      .filter((p) => matches(query.q, p.firstName, p.lastName))
      .sort(byPerson)
      .map((p) => {
        const { address: _address, ...rest } = p;
        return {
          ...rest,
          children: p.childIds
            .map((cid) => byId(db.students, cid))
            .filter((c): c is StudentDoc => Boolean(c))
            .map((c) => ({
              _id: c._id,
              name: `${c.firstName} ${c.lastName}`,
              admissionNumber: c.admissionNumber,
            })),
        };
      });
    return paginate(rows, query);
  }
  const assertChildren = (ids: string[] | undefined) => {
    for (const cid of ids ?? [])
      if (!byId(db.students, cid)) notFound("Student");
  };
  if (method === "POST" && !id) {
    const input = parse(createParentSchema, body, "request body");
    assertChildren(input.childIds);
    if (input.email) {
      if (db.emails.has(input.email))
        conflict("A user with this email already exists.");
      db.emails.add(input.email);
    }
    const { email, ...rest } = input;
    const doc = {
      ...newBase(0x91),
      userId: email ? oid(0x99, 0x100000 + db.nextId++) : null,
      phone: null,
      address: null,
      ...rest,
      occupation: rest.occupation ?? "",
      relation: rest.relation ?? "guardian",
      childIds: rest.childIds ?? [],
    } as (typeof db.parents)[number];
    db.parents.push(doc);
    for (const cid of doc.childIds) {
      const s = byId(db.students, cid);
      if (s && !s.parentIds.includes(doc._id)) s.parentIds.push(doc._id);
    }
    return ok(doc, 201);
  }
  const doc = byId(db.parents, id) ?? notFound("Parent");
  if (method === "GET") return ok(doc);
  if (method === "PATCH") {
    const input = parse(updateParentSchema, body, "request body");
    const { email: _email, ...rest } = input;
    if (rest.childIds) {
      assertChildren(rest.childIds);
      const next = new Set(rest.childIds);
      for (const s of db.students) {
        const linked = s.parentIds.includes(doc._id);
        if (next.has(s._id) && !linked) s.parentIds.push(doc._id);
        if (!next.has(s._id) && linked)
          s.parentIds = s.parentIds.filter((p) => p !== doc._id);
      }
    }
    return ok(touch(doc, rest as Partial<typeof doc>));
  }
  if (method === "DELETE") {
    softDelete(doc);
    for (const s of db.students)
      s.parentIds = s.parentIds.filter((p) => p !== doc._id);
    return ok(undefined, 204);
  }
  return null;
}

function staff(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listStaffQuery, q, "query string");
    const rows = live(db.staff)
      .filter((s) =>
        matches(query.q, s.firstName, s.lastName, s.employeeId, s.department)
      )
      .sort(byPerson)
      .map(listPii);
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = iso(parse(createStaffSchema, body, "request body"));
    if (live(db.staff).some((s) => s.employeeId === input.employeeId)) {
      conflict("Another record already uses this employee ID.");
    }
    if (input.email) {
      if (db.emails.has(input.email))
        conflict("A user with this email already exists.");
      db.emails.add(input.email);
    }
    const { email, ...rest } = input;
    const doc = {
      ...newBase(0x81),
      userId: email ? oid(0x89, 0x100000 + db.nextId++) : null,
      phone: null,
      dateOfBirth: null,
      address: null,
      joinedAt: null,
      ...rest,
      designation: rest.designation ?? "",
      department: rest.department ?? "",
    } as (typeof db.staff)[number];
    db.staff.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.staff, id) ?? notFound("Staff member");
  if (method === "GET") return ok(doc);
  if (method === "PATCH") {
    return ok(
      touch(
        doc,
        iso(parse(updateStaffSchema, body, "request body")) as Partial<
          typeof doc
        >
      )
    );
  }
  if (method === "DELETE") {
    softDelete(doc);
    return ok(undefined, 204);
  }
  return null;
}

function enrollments(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listEnrollmentsQuery, q, "query string");
    const rows = live(db.enrollments)
      .filter(
        (e) =>
          (!query.academicYearId ||
            e.academicYearId === query.academicYearId) &&
          (!query.sectionId || e.sectionId === query.sectionId) &&
          (!query.studentId || e.studentId === query.studentId)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = parse(enrollStudentSchema, body, "request body");
    const student = byId(db.students, input.studentId) ?? notFound("Student");
    const section = byId(db.sections, input.sectionId) ?? notFound("Section");
    if (!byId(db.academicYears, input.academicYearId))
      notFound("Academic year");
    assertSectionInYear(section, input.academicYearId);
    if (
      live(db.enrollments).some(
        (e) =>
          e.studentId === student._id &&
          e.academicYearId === input.academicYearId
      )
    ) {
      conflict("Student is already enrolled for this academic year.");
    }
    assertSeat(section);
    const doc: EnrollmentDoc = {
      ...newBase(0xf2),
      studentId: student._id,
      academicYearId: input.academicYearId,
      sectionId: section._id,
      rollNumber: input.rollNumber ?? null,
      status: "active",
      enrolledAt: now(),
      endedAt: null,
    };
    db.enrollments.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.enrollments, id) ?? notFound("Enrollment");
  if (method === "PATCH") {
    const input = parse(updateEnrollmentSchema, body, "request body");
    const reactivating = input.status === "active" && doc.status !== "active";
    const moving =
      Boolean(input.sectionId) && input.sectionId !== doc.sectionId;
    const target = input.sectionId
      ? byId(db.sections, input.sectionId)
      : byId(db.sections, doc.sectionId);
    if (input.sectionId && !target) notFound("Section");
    if (target) {
      assertSectionInYear(target, doc.academicYearId);
      if (moving || reactivating) assertSeat(target);
    }
    const patch: Partial<EnrollmentDoc> = { ...input };
    if (input.status && input.status !== "active") patch.endedAt = now();
    if (input.status === "active") patch.endedAt = null;
    return ok(touch(doc, patch));
  }
  return null;
}

function attendance(
  method: string,
  sub: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && sub === "summary") {
    const { date } = parse(attendanceSummaryQuery, q, "query string");
    const day = startOfDayIso(date);
    const yearId = currentYearId();
    const classes = live(db.classes).filter(
      (c) => !yearId || c.academicYearId === yearId
    );
    const rows = live(db.sections)
      .filter((s) => classes.some((c) => c._id === s.classId))
      .map((s) => {
        const counts = {
          enrolled: enrolledIn(s._id),
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
        };
        for (const r of live(db.attendance)) {
          if (r.sectionId === s._id && r.date === day) counts[r.status]++;
        }
        return {
          sectionId: s._id,
          sectionName: s.name,
          classId: s.classId,
          className: classes.find((c) => c._id === s.classId)?.name ?? "",
          ...counts,
          marked: counts.present + counts.absent + counts.late + counts.excused,
        };
      })
      .sort(
        (a, b) =>
          a.className.localeCompare(b.className, undefined, {
            numeric: true,
          }) ||
          a.sectionName.localeCompare(b.sectionName, undefined, {
            numeric: true,
          })
      );
    const totals = rows.reduce(
      (t, r) => ({
        sections: t.sections + 1,
        sectionsComplete:
          t.sectionsComplete +
          (r.enrolled > 0 && r.marked >= r.enrolled ? 1 : 0),
        enrolled: t.enrolled + r.enrolled,
        marked: t.marked + r.marked,
        present: t.present + r.present,
        absent: t.absent + r.absent,
        late: t.late + r.late,
        excused: t.excused + r.excused,
      }),
      {
        sections: 0,
        sectionsComplete: 0,
        enrolled: 0,
        marked: 0,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      }
    );
    return ok({ date: day, totals, sections: rows });
  }
  if (method === "GET" && sub === "history") {
    const query = parse(attendanceHistoryQuery, q, "query string");
    const rows = live(db.attendance)
      .filter(
        (r) =>
          (!query.studentId || r.studentId === query.studentId) &&
          (!query.sectionId || r.sectionId === query.sectionId) &&
          (!query.from || r.date >= startOfDayIso(query.from)) &&
          (!query.to || r.date <= startOfDayIso(query.to))
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    return paginate(rows, query);
  }
  if (method === "GET" && !sub) {
    const { date, sectionId } = parse(listAttendanceQuery, q, "query string");
    const section = byId(db.sections, sectionId) ?? notFound("Section");
    const day = startOfDayIso(date);
    const roster = activeEnrollments()
      .filter((e) => e.sectionId === section._id)
      .map((e) => {
        const s = byId(db.students, e.studentId);
        if (!s) return null;
        const rec = live(db.attendance).find(
          (r) =>
            r.date === day &&
            r.sectionId === section._id &&
            r.studentId === s._id
        );
        return {
          studentId: s._id,
          admissionNumber: s.admissionNumber,
          rollNumber: e.rollNumber || null,
          firstName: s.firstName,
          lastName: s.lastName,
          status: rec?.status ?? null,
          note: rec?.note ?? "",
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort(
        (a, b) =>
          (a.rollNumber ?? "").localeCompare(b.rollNumber ?? "", undefined, {
            numeric: true,
          }) || a.lastName.localeCompare(b.lastName)
      );
    return ok({ date: day, sectionId: section._id, roster });
  }
  if (method === "POST" && !sub) {
    const input = parse(bulkMarkAttendanceSchema, body, "request body");
    const section = byId(db.sections, input.sectionId) ?? notFound("Section");
    const day = startOfDayIso(input.date);
    let upserted = 0;
    let modified = 0;
    for (const entry of input.entries) {
      const e = activeEnrollments().find(
        (x) => x.sectionId === section._id && x.studentId === entry.studentId
      );
      if (!e) {
        fail(
          400,
          "VALIDATION_ERROR",
          `Student ${entry.studentId} is not enrolled in this section.`
        );
      }
      const existing = live(db.attendance).find(
        (r) =>
          r.date === day &&
          r.sectionId === section._id &&
          r.studentId === entry.studentId
      );
      if (existing) {
        touch(existing, { status: entry.status, note: entry.note ?? "" });
        modified++;
      } else {
        db.attendance.push({
          ...newBase(0x71),
          date: day,
          sectionId: section._id,
          classId: section.classId,
          academicYearId: e!.academicYearId,
          studentId: entry.studentId,
          status: entry.status as AttendanceStatus,
          note: entry.note ?? "",
          markedById: DEMO_ACTOR_ID,
        });
        upserted++;
      }
    }
    return ok({
      date: day,
      sectionId: section._id,
      upserted,
      modified,
      total: input.entries.length,
    });
  }
  return null;
}

function staffAttendance(method: string, q: Query, body: unknown) {
  if (method === "GET") {
    const { date } = parse(listStaffAttendanceQuery, q, "query string");
    const day = startOfDayIso(date);
    const recs = live(db.staffAttendance).filter((r) => r.date === day);
    return ok({
      date: day,
      teachers: live(db.teachers)
        .sort(byPerson)
        .map((t) => {
          const r = recs.find((x) => x.teacherId === t._id);
          return {
            teacherId: t._id,
            employeeId: t.employeeId,
            firstName: t.firstName,
            lastName: t.lastName,
            status: r?.status ?? null,
            note: r?.note ?? "",
          };
        }),
      staff: live(db.staff)
        .sort(byPerson)
        .map((s) => {
          const r = recs.find((x) => x.staffId === s._id);
          return {
            staffId: s._id,
            employeeId: s.employeeId,
            firstName: s.firstName,
            lastName: s.lastName,
            department: s.department,
            status: r?.status ?? null,
            note: r?.note ?? "",
          };
        }),
    });
  }
  if (method === "POST") {
    const input = parse(bulkMarkStaffAttendanceSchema, body, "request body");
    const day = startOfDayIso(input.date);
    for (const entry of input.entries) {
      const existing = live(db.staffAttendance).find(
        (r) =>
          r.date === day &&
          ((entry.teacherId && r.teacherId === entry.teacherId) ||
            (entry.staffId && r.staffId === entry.staffId))
      );
      if (existing)
        touch(existing, { status: entry.status, note: entry.note ?? "" });
      else {
        db.staffAttendance.push({
          ...newBase(0x72),
          date: day,
          teacherId: entry.teacherId ?? null,
          staffId: entry.staffId ?? null,
          status: entry.status as AttendanceStatus,
          note: entry.note ?? "",
        });
      }
    }
    return ok({ date: day, total: input.entries.length });
  }
  return null;
}

function exams(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listExamsQuery, q, "query string");
    const rows = live(db.exams)
      .filter(
        (e) =>
          !query.academicYearId || e.academicYearId === query.academicYearId
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = iso(parse(createExamSchema, body, "request body"));
    if (!byId(db.academicYears, input.academicYearId))
      notFound("Academic year");
    const doc = {
      ...newBase(0x61),
      ...input,
      maxMarks: input.maxMarks ?? 100,
      subjectIds: input.subjectIds ?? [],
      classIds: input.classIds ?? [],
      description: input.description ?? "",
    } as (typeof db.exams)[number];
    db.exams.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.exams, id) ?? notFound("Exam");
  if (method === "PATCH") {
    return ok(
      touch(
        doc,
        iso(parse(updateExamSchema, body, "request body")) as Partial<
          typeof doc
        >
      )
    );
  }
  if (method === "DELETE") {
    for (const g of live(db.grades)) if (g.examId === doc._id) softDelete(g);
    for (const r of live(db.remarks)) if (r.examId === doc._id) r.examId = null;
    softDelete(doc);
    return ok(undefined, 204);
  }
  return null;
}

function grades(method: string, q: Query, body: unknown) {
  if (method === "GET") {
    const query = parse(listGradesQuery, q, "query string");
    const exam = byId(db.exams, query.examId);
    const section = byId(db.sections, query.sectionId);
    const subject = byId(db.subjects, query.subjectId);
    if (!exam || !section || !subject) notFound("Exam, section, or subject");
    const rows = activeEnrollments()
      .filter(
        (e) =>
          e.sectionId === section!._id &&
          e.academicYearId === exam!.academicYearId
      )
      .map((e) => byId(db.students, e.studentId))
      .filter((s): s is StudentDoc => Boolean(s))
      .sort(byPerson)
      .map((s) => {
        const g = live(db.grades).find(
          (x) =>
            x.examId === exam!._id &&
            x.subjectId === subject!._id &&
            x.studentId === s._id
        );
        return {
          studentId: s._id,
          admissionNumber: s.admissionNumber,
          firstName: s.firstName,
          lastName: s.lastName,
          marksObtained: g?.marksObtained ?? null,
          percentage: g?.percentage ?? null,
          letter: g?.letter ?? null,
          remark: g?.remark ?? "",
        };
      });
    return ok({
      examId: exam!._id,
      sectionId: section!._id,
      subjectId: subject!._id,
      maxMarks: exam!.maxMarks,
      rows,
    });
  }
  if (method === "POST") {
    const input = parse(bulkEnterGradesSchema, body, "request body");
    const exam = byId(db.exams, input.examId) ?? notFound("Exam");
    for (const entry of input.entries) {
      if (entry.marksObtained > exam.maxMarks) {
        fail(400, "VALIDATION_ERROR", `Marks cannot exceed ${exam.maxMarks}.`);
      }
      const percentage =
        Math.round((entry.marksObtained / exam.maxMarks) * 10000) / 100;
      const existing = live(db.grades).find(
        (g) =>
          g.examId === exam._id &&
          g.subjectId === input.subjectId &&
          g.studentId === entry.studentId
      );
      const values = {
        marksObtained: entry.marksObtained,
        maxMarks: exam.maxMarks,
        percentage,
        letter: letterFor(percentage),
        remark: entry.remark ?? "",
      };
      if (existing) touch(existing, values);
      else {
        db.grades.push({
          ...newBase(0x51),
          examId: exam._id,
          studentId: entry.studentId,
          subjectId: input.subjectId,
          sectionId: input.sectionId,
          ...values,
        });
      }
    }
    return ok({ total: input.entries.length });
  }
  return null;
}

function remarks(
  method: string,
  id: string | undefined,
  q: Query,
  body: unknown
) {
  if (method === "GET" && !id) {
    const query = parse(listRemarksQuery, q, "query string");
    const rows = live(db.remarks)
      .filter(
        (r) =>
          (!query.studentId || r.studentId === query.studentId) &&
          (!query.examId || r.examId === query.examId) &&
          (!query.sectionId || r.sectionId === query.sectionId)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, query);
  }
  if (method === "POST" && !id) {
    const input = parse(createRemarkSchema, body, "request body");
    if (!byId(db.students, input.studentId)) notFound("Student");
    const doc = {
      ...newBase(0x41),
      authorId: DEMO_ACTOR_ID,
      examId: null,
      sectionId: null,
      ...input,
      visibility: input.visibility ?? "parent",
    } as (typeof db.remarks)[number];
    db.remarks.push(doc);
    return ok(doc, 201);
  }
  const doc = byId(db.remarks, id) ?? notFound("Remark");
  if (method === "DELETE") {
    softDelete(doc);
    return ok(undefined, 204);
  }
  return null;
}

function dashboard() {
  const today = startOfDayIso(new Date());
  const todays = live(db.attendance).filter((r) => r.date === today);
  const buckets = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const r of todays) buckets[r.status]++;
  const year = live(db.academicYears).find((y) => y.isCurrent);
  return ok({
    counts: {
      students: live(db.students).length,
      teachers: live(db.teachers).length,
      staff: live(db.staff).length,
      parents: live(db.parents).length,
      classes: live(db.classes).length,
      sections: live(db.sections).length,
    },
    finance: SAMPLE_SUMMARY.finance,
    attendance: {
      today: buckets,
      sectionsMarkedToday: new Set(todays.map((r) => r.sectionId)).size,
    },
    setup: {
      academicYears: live(db.academicYears).length,
      currentAcademicYear: year?.name ?? null,
      subjects: live(db.subjects).length,
      enrolledStudents: activeEnrollments().length,
    },
    feesTrend: SAMPLE_SUMMARY.feesTrend,
  });
}

// ─── profiles, student records, reports (mirror the API aggregates) ────

const DAY_MS = 86_400_000;

function attendanceSummary(statuses: AttendanceStatus[]) {
  const counts = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const st of statuses) counts[st]++;
  const total = statuses.length;
  return {
    ...counts,
    total,
    rate:
      total === 0
        ? 0
        : Math.round(((counts.present + counts.late) / total) * 1000) / 10,
  };
}

function employeeRecords(
  match: (r: (typeof db.staffAttendance)[number]) => boolean
) {
  const since = new Date(Date.now() - 89 * DAY_MS).toISOString().slice(0, 10);
  const rows = live(db.staffAttendance)
    .filter((r) => match(r) && r.date.slice(0, 10) >= since)
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    attendance: {
      summary: attendanceSummary(rows.map((r) => r.status)),
      records: rows
        .slice(0, 30)
        .map((r) => ({ date: r.date, status: r.status, note: r.note })),
    },
    // Payroll isn't part of the demo school.
    payslips: [],
  };
}

function teacherOverview(id: string | undefined) {
  const t = byId(db.teachers, id) ?? notFound("Teacher");
  return ok({
    sections: live(db.sections)
      .filter((s) => s.teacherId === t._id)
      .sort(byName)
      .map(enrichSection),
    homeroomClasses: live(db.classes)
      .filter((c) => c.classTeacherId === t._id)
      .map((c) => ({ _id: c._id, name: c.name })),
    subjects: live(db.subjects)
      .filter((s) => t.subjectIds.includes(s._id))
      .map((s) => ({ _id: s._id, name: s.name, code: s.code })),
    ...employeeRecords((r) => r.teacherId === t._id),
  });
}

function staffOverview(id: string | undefined) {
  const m = byId(db.staff, id) ?? notFound("Staff member");
  return ok(employeeRecords((r) => r.staffId === m._id));
}

function parentOverview(id: string | undefined) {
  const p = byId(db.parents, id) ?? notFound("Parent");
  return ok({
    children: live(db.students)
      .filter((s) => s.parentIds.includes(p._id))
      .sort(byPerson)
      .map((s) => ({
        _id: s._id,
        name: `${s.firstName} ${s.lastName}`,
        admissionNumber: s.admissionNumber,
        placement: currentEnrollment(s._id),
      })),
  });
}

function studentGrades(studentId: string) {
  const mine = live(db.grades).filter((g) => g.studentId === studentId);
  const exams = live(db.exams).filter((e) =>
    mine.some((g) => g.examId === e._id)
  );
  return exams
    .map((e) => {
      const subjects = mine
        .filter((g) => g.examId === e._id)
        .map((g) => {
          const subject = byId(db.subjects, g.subjectId);
          return {
            subjectId: g.subjectId,
            subject: subject?.name ?? "Subject",
            code: subject?.code ?? "",
            marksObtained: g.marksObtained,
            maxMarks: g.maxMarks,
            percentage: g.percentage,
            letter: g.letter,
            remark: g.remark,
          };
        })
        .sort((a, b) => a.subject.localeCompare(b.subject));
      const obtained = subjects.reduce((sum, r) => sum + r.marksObtained, 0);
      const max = subjects.reduce((sum, r) => sum + r.maxMarks, 0);
      const percentage =
        max === 0 ? 0 : Math.round((obtained / max) * 10000) / 100;
      return {
        exam: {
          _id: e._id,
          name: e.name,
          startDate: e.startDate,
          endDate: e.endDate,
        },
        subjects,
        totals: {
          marksObtained: obtained,
          maxMarks: max,
          percentage,
          letter: letterFor(percentage),
        },
      };
    })
    .sort((a, b) => b.exam.startDate.localeCompare(a.exam.startDate));
}

function studentRecord(
  id: string | undefined,
  sub: string | undefined,
  q: Query,
  _subId: string | undefined
) {
  const s = byId(db.students, id) ?? notFound("Student");
  if (!sub) {
    return ok({
      student: {
        _id: s._id,
        admissionNumber: s.admissionNumber,
        firstName: s.firstName,
        lastName: s.lastName,
        gender: s.gender,
      },
      placement: currentEnrollment(s._id),
      parents: live(db.parents)
        .filter((p) => s.parentIds.includes(p._id))
        .map((p) => ({
          _id: p._id,
          name: `${p.firstName} ${p.lastName}`,
          relation: p.relation,
        })),
      access: {
        relation: "school",
        profile: true,
        attendance: true,
        grades: true,
        remarks: ["private", "parent", "public"],
        fees: true,
        pay: false,
      },
    });
  }
  if (sub === "attendance") {
    const to = (q.to ?? new Date().toISOString()).slice(0, 10);
    const from = (
      q.from ?? new Date(Date.now() - 89 * DAY_MS).toISOString()
    ).slice(0, 10);
    const rows = live(db.attendance)
      .filter(
        (r) =>
          r.studentId === s._id &&
          r.date.slice(0, 10) >= from &&
          r.date.slice(0, 10) <= to
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    return ok({
      records: rows.map((r) => ({
        date: r.date,
        status: r.status,
        note: r.note,
      })),
      summary: attendanceSummary(rows.map((r) => r.status)),
      range: { from: `${from}T00:00:00.000Z`, to: `${to}T00:00:00.000Z` },
    });
  }
  if (sub === "grades") return ok(studentGrades(s._id));
  if (sub === "remarks") {
    return ok(
      live(db.remarks)
        .filter((r) => r.studentId === s._id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({
          _id: r._id,
          type: r.type,
          visibility: r.visibility,
          body: r.body,
          createdAt: r.createdAt,
          author: "Demo admin",
          authorId: r.authorId,
        }))
    );
  }
  if (sub === "fees") {
    // Fees aren't part of the demo school.
    return ok({
      invoices: [],
      payments: [],
      totals: { due: 0 },
      currency: "USD",
      locale: "en-US",
      canPay: false,
    });
  }
  return null;
}

function reportsOverview(q: Query) {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const from = (q.from ?? monthStart).slice(0, 10);
  const to = (q.to ?? today).slice(0, 10);
  const rows = live(db.attendance).filter(
    (r) => r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= to
  );
  const byClass = new Map<string, AttendanceStatus[]>();
  const byStudent = new Map<
    string,
    { statuses: AttendanceStatus[]; classId: string }
  >();
  for (const r of rows) {
    byClass.set(r.classId, [...(byClass.get(r.classId) ?? []), r.status]);
    const entry = byStudent.get(r.studentId) ?? {
      statuses: [],
      classId: r.classId,
    };
    entry.statuses.push(r.status);
    byStudent.set(r.studentId, entry);
  }
  const className = (id: string) => byId(db.classes, id)?.name ?? "Class";
  const chronic = [...byStudent.entries()]
    .map(([studentId, v]) => ({
      studentId,
      ...v,
      summary: attendanceSummary(v.statuses),
    }))
    .filter((x) => x.summary.total >= 5 && x.summary.rate < 75)
    .sort((a, b) => a.summary.rate - b.summary.rate)
    .slice(0, 50)
    .map((x) => {
      const st = byId(db.students, x.studentId);
      return {
        studentId: x.studentId,
        name: st ? `${st.firstName} ${st.lastName}` : "Student",
        admissionNumber: st?.admissionNumber ?? "",
        className: className(x.classId),
        daysRecorded: x.summary.total,
        daysAbsent: x.summary.absent,
        rate: x.summary.rate,
      };
    });

  const exams = live(db.exams).sort((a, b) =>
    b.startDate.localeCompare(a.startDate)
  );
  const exam =
    (q.examId ? exams.find((e) => e._id === q.examId) : undefined) ?? exams[0];
  const classResults = new Map<
    string,
    {
      students: number;
      sum: number;
      passed: number;
      top: { name: string; percentage: number } | null;
    }
  >();
  if (exam) {
    const perStudent = new Map<
      string,
      { obtained: number; max: number; sectionId: string }
    >();
    for (const g of live(db.grades).filter((x) => x.examId === exam._id)) {
      const e = perStudent.get(g.studentId) ?? {
        obtained: 0,
        max: 0,
        sectionId: g.sectionId,
      };
      e.obtained += g.marksObtained;
      e.max += g.maxMarks;
      perStudent.set(g.studentId, e);
    }
    for (const [studentId, v] of perStudent) {
      const cid = byId(db.sections, v.sectionId)?.classId;
      if (!cid) continue;
      const pct = v.max === 0 ? 0 : (v.obtained / v.max) * 100;
      const entry = classResults.get(cid) ?? {
        students: 0,
        sum: 0,
        passed: 0,
        top: null,
      };
      entry.students++;
      entry.sum += pct;
      if (pct >= 40) entry.passed++;
      if (!entry.top || pct > entry.top.percentage) {
        const st = byId(db.students, studentId);
        entry.top = {
          name: st ? `${st.firstName} ${st.lastName}` : "Student",
          percentage: Math.round(pct * 10) / 10,
        };
      }
      classResults.set(cid, entry);
    }
  }
  const numeric = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true });
  return ok({
    range: { from: `${from}T00:00:00.000Z`, to: `${to}T00:00:00.000Z` },
    currency: "USD",
    locale: "en-US",
    canExport: false,
    attendance: {
      byClass: [...byClass.entries()]
        .map(([classId, statuses]) => ({
          classId,
          className: className(classId),
          ...attendanceSummary(statuses),
        }))
        .sort((a, b) => numeric(a.className, b.className)),
      chronicAbsentees: chronic,
      threshold: 75,
    },
    // Fees aren't part of the demo school.
    fees: null,
    results: {
      exam: exam ? { _id: exam._id, name: exam.name } : null,
      exams: exams.slice(0, 30).map((e) => ({ _id: e._id, name: e.name })),
      passMark: 40,
      classes: [...classResults.entries()]
        .map(([classId, e]) => ({
          classId,
          className: className(classId),
          students: e.students,
          average: Math.round((e.sum / e.students) * 10) / 10,
          passRate: Math.round((e.passed / e.students) * 1000) / 10,
          top: e.top,
        }))
        .sort((a, b) => numeric(a.className, b.className)),
    },
  });
}

// ─── entry point ───────────────────────────────────────────────────────

export async function demoRequest(
  method: string,
  path: string,
  query: Record<string, string | number | boolean | undefined> | undefined,
  rawBody: unknown
): Promise<DemoResponse> {
  // A short pause so loading states read the same as with the real API.
  await new Promise((resolve) => setTimeout(resolve, 120));
  const q: Query = {};
  for (const [k, v] of Object.entries(query ?? {}))
    if (v !== undefined) q[k] = String(v);
  // Mimic the wire: dates become strings, undefined keys disappear.
  const body: unknown =
    rawBody === undefined ? undefined : JSON.parse(JSON.stringify(rawBody));
  const [root, id, sub, subId] = path.split("?")[0]!.split("/").filter(Boolean);

  let res: DemoResponse | null = null;
  switch (root) {
    case "academic-years":
      res = academicYears(method, id, q, body);
      break;
    case "subjects":
      res = subjects(method, id, q, body);
      break;
    case "classes":
      res = classes(method, id, q, body);
      break;
    case "sections":
      res = sections(method, id, q, body);
      break;
    case "teachers":
      res =
        sub === "overview" && method === "GET"
          ? teacherOverview(id)
          : sub
            ? null
            : teachers(method, id, q, body);
      break;
    case "students":
      res = students(method, id, q, body);
      break;
    case "parents":
      res =
        sub === "overview" && method === "GET"
          ? parentOverview(id)
          : sub
            ? null
            : parents(method, id, q, body);
      break;
    case "staff":
      res =
        sub === "overview" && method === "GET"
          ? staffOverview(id)
          : sub
            ? null
            : staff(method, id, q, body);
      break;
    case "enrollments":
      res = enrollments(method, id, q, body);
      break;
    case "attendance":
      res = attendance(method, id, q, body);
      break;
    case "staff-attendance":
      res = staffAttendance(method, q, body);
      break;
    case "exams":
      res = exams(method, id, q, body);
      break;
    case "grades":
      res = grades(method, q, body);
      break;
    case "remarks":
      res = remarks(method, id, q, body);
      break;
    case "dashboard":
      if (method === "GET" && id === "summary") res = dashboard();
      break;
    case "student-records":
      if (method === "GET") res = studentRecord(id, sub, q, subId);
      break;
    case "reports":
      if (method === "GET" && id === "overview") res = reportsOverview(q);
      break;
  }
  if (!res)
    fail(404, "NOT_FOUND", "This action is not available in demo mode.");
  // Hand out copies: later demo edits must not mutate cached query data.
  return JSON.parse(JSON.stringify(res)) as DemoResponse;
}
