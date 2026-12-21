// End-to-end setup of a freshly approved school through the API: academic
// year -> class -> section -> people -> enrollment -> attendance. Also covers the
// guards that keep that structure consistent (delete blockers, capacity,
// year mismatch, tenant isolation) and the admin read access to gradebook +
// remarks that the `:own_classes`-only gates used to block.

import { describe, it, expect } from "vitest";
import request from "supertest";
import type { Types } from "mongoose";
import {
  AuditLog,
  Enrollment,
  Permission,
  Role,
  RolePermission,
  Section,
  Student,
  Teacher,
  User,
  UserRole,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";
import { hashPassword } from "../../../utils/argon.js";
import { syncExistingTenantRoles } from "../../../services/rbac/seed.js";

bootIntegrationSuite();

type Agent = ReturnType<typeof request.agent>;

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken as string };
}

function client(agent: Agent, csrf: string) {
  return {
    get: (path: string) => agent.get(`/api/v1${path}`),
    post: (path: string, body: object) =>
      agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body),
    patch: (path: string, body: object) =>
      agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body),
    del: (path: string) =>
      agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf),
  };
}

async function adminClient(name: string, email: string) {
  const { school, admin, adminPassword } = await makeActiveSchool({
    name,
    adminEmail: email,
  });
  const { agent, csrf } = await login(admin.email, adminPassword);
  return { school, admin, api: client(agent, csrf) };
}

type Api = Awaited<ReturnType<typeof adminClient>>["api"];

async function createStructure(api: Api, opts: { capacity?: number } = {}) {
  const year = await api.post("/academic-years", {
    name: "2026-2027",
    startDate: "2026-06-01",
    endDate: "2027-05-31",
    isCurrent: true,
  });
  expect(year.status).toBe(201);
  const cls = await api.post("/classes", {
    academicYearId: year.body.data._id,
    name: "Grade 9",
  });
  expect(cls.status).toBe(201);
  const section = await api.post("/sections", {
    classId: cls.body.data._id,
    name: "A",
    capacity: opts.capacity ?? 40,
  });
  expect(section.status).toBe(201);
  return {
    yearId: year.body.data._id as string,
    classId: cls.body.data._id as string,
    sectionId: section.body.data._id as string,
  };
}

async function addStudent(
  api: Api,
  admissionNumber: string,
  firstName = "Sam"
) {
  const res = await api.post("/students", {
    admissionNumber,
    firstName,
    lastName: "Sterling",
    gender: "unspecified",
  });
  expect(res.status).toBe(201);
  return res.body.data._id as string;
}

// A teacher with a known password (the API path emails a setup link instead).
async function makeTeacher(schoolId: Types.ObjectId, email: string) {
  const password = "Secret123!";
  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    firstName: "Tara",
    lastName: "Teach",
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: new Date(),
  });
  const role = await Role.findOne({ key: "teacher", schoolId });
  await UserRole.create({ userId: user._id, roleId: role!._id, schoolId });
  const teacher = await Teacher.create({
    schoolId,
    userId: user._id,
    employeeId: `T-${email.split("@")[0]}`,
    firstName: "Tara",
    lastName: "Teach",
    subjectIds: [],
  });
  return { user, teacher, password };
}

describe("school setup — admin workflow", () => {
  it("builds year -> class -> section -> enrollment and reflects it in every list", async () => {
    const { api } = await adminClient("Setup School", "setup@school.test");
    const { yearId, classId, sectionId } = await createStructure(api);
    const studentId = await addStudent(api, "S-001");

    const enrolled = await api.post("/enrollments", {
      studentId,
      academicYearId: yearId,
      sectionId,
      rollNumber: "1",
    });
    expect(enrolled.status).toBe(201);

    const students = await api.get("/students");
    expect(students.status).toBe(200);
    expect(students.body.data[0].enrollment).toMatchObject({
      sectionId,
      sectionName: "A",
      classId,
      className: "Grade 9",
      rollNumber: "1",
    });

    const byClass = await api.get(`/students?classId=${classId}`);
    expect(byClass.body.data).toHaveLength(1);

    const classes = await api.get("/classes");
    expect(classes.body.data[0]).toMatchObject({
      sectionCount: 1,
      studentCount: 1,
      academicYear: { _id: yearId, name: "2026-2027", isCurrent: true },
    });

    const detail = await api.get(`/classes/${classId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.name).toBe("Grade 9");

    const sections = await api.get(`/sections?classId=${classId}`);
    expect(sections.body.data[0]).toMatchObject({
      className: "Grade 9",
      enrolledCount: 1,
    });

    const dashboard = await api.get("/dashboard/summary");
    expect(dashboard.body.data.setup).toMatchObject({
      academicYears: 1,
      currentAcademicYear: "2026-2027",
      enrolledStudents: 1,
    });
  });

  it("summarises the day's attendance per section", async () => {
    const { api } = await adminClient("Summary School", "summary@school.test");
    const { yearId, sectionId } = await createStructure(api);
    const a = await addStudent(api, "S-010", "Ana");
    const b = await addStudent(api, "S-011", "Ben");
    for (const studentId of [a, b]) {
      await api.post("/enrollments", {
        studentId,
        academicYearId: yearId,
        sectionId,
      });
    }

    const before = await api.get("/attendance/summary?date=2026-09-01");
    expect(before.status).toBe(200);
    expect(before.body.data.totals).toMatchObject({
      sections: 1,
      enrolled: 2,
      marked: 0,
    });

    const marked = await api.post("/attendance", {
      date: "2026-09-01",
      sectionId,
      entries: [
        { studentId: a, status: "present" },
        { studentId: b, status: "absent" },
      ],
    });
    expect(marked.status).toBe(200);

    const after = await api.get("/attendance/summary?date=2026-09-01");
    expect(after.body.data.sections[0]).toMatchObject({
      sectionId,
      className: "Grade 9",
      enrolled: 2,
      marked: 2,
      present: 1,
      absent: 1,
    });
    expect(after.body.data.totals.sectionsComplete).toBe(1);
  });

  it("lets the school admin open the gradebook and remarks", async () => {
    const { api } = await adminClient("Grades School", "grades@school.test");
    const { sectionId } = await createStructure(api);

    const remarks = await api.get("/remarks");
    expect(remarks.status).toBe(200);

    // Unknown exam/subject -> 404, which proves the permission gate let us in.
    const grades = await api.get(
      `/grades?examId=${sectionId}&sectionId=${sectionId}&subjectId=${sectionId}`
    );
    expect(grades.status).toBe(404);
  });

  it("reports a duplicate admission number as 409, not 500", async () => {
    const { api } = await adminClient("Dupe School", "dupe@school.test");
    await addStudent(api, "S-100");
    const dupe = await api.post("/students", {
      admissionNumber: "S-100",
      firstName: "Again",
      lastName: "Again",
    });
    expect(dupe.status).toBe(409);
    expect(dupe.body.error.code).toBe("CONFLICT");
    expect(dupe.body.error.message).toMatch(/admission number/u);
  });

  it("matches search text literally", async () => {
    const { api } = await adminClient("Search School", "search@school.test");
    await addStudent(api, "S-(1)");
    const res = await api.get(`/students?q=${encodeURIComponent("S-(1)")}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });
});

describe("school setup — structural guards", () => {
  it("refuses to delete a year, class, or section that still has dependents", async () => {
    const { api } = await adminClient("Guard School", "guard@school.test");
    const { yearId, classId, sectionId } = await createStructure(api);
    const studentId = await addStudent(api, "S-200");
    await api.post("/enrollments", {
      studentId,
      academicYearId: yearId,
      sectionId,
    });

    expect((await api.del(`/academic-years/${yearId}`)).status).toBe(409);
    expect((await api.del(`/classes/${classId}`)).status).toBe(409);
    const section = await api.del(`/sections/${sectionId}`);
    expect(section.status).toBe(409);
    expect(section.body.error.message).toMatch(/enrolled/u);
  });

  it("enforces section capacity on enroll", async () => {
    const { api } = await adminClient("Full School", "full@school.test");
    const { yearId, sectionId } = await createStructure(api, { capacity: 1 });
    const first = await addStudent(api, "S-300");
    const second = await addStudent(api, "S-301");
    expect(
      (
        await api.post("/enrollments", {
          studentId: first,
          academicYearId: yearId,
          sectionId,
        })
      ).status
    ).toBe(201);
    const full = await api.post("/enrollments", {
      studentId: second,
      academicYearId: yearId,
      sectionId,
    });
    expect(full.status).toBe(409);
    expect(full.body.error.message).toMatch(/full/u);
  });

  it("rejects an enrollment whose section is in another academic year", async () => {
    const { api } = await adminClient("Year School", "year@school.test");
    const { sectionId } = await createStructure(api);
    const otherYear = await api.post("/academic-years", {
      name: "2027-2028",
      startDate: "2027-06-01",
      endDate: "2028-05-31",
    });
    const studentId = await addStudent(api, "S-400");
    const res = await api.post("/enrollments", {
      studentId,
      academicYearId: otherYear.body.data._id,
      sectionId,
    });
    expect(res.status).toBe(400);
  });

  it("closes a deleted student's enrollment so rosters stay accurate", async () => {
    const { api } = await adminClient("Leave School", "leave@school.test");
    const { yearId, sectionId } = await createStructure(api);
    const studentId = await addStudent(api, "S-500");
    await api.post("/enrollments", {
      studentId,
      academicYearId: yearId,
      sectionId,
    });

    expect((await api.del(`/students/${studentId}`)).status).toBe(204);
    const enrollment = await Enrollment.findOne({ studentId });
    expect(enrollment?.status).toBe("withdrawn");
    const sections = await api.get("/sections");
    expect(sections.body.data[0].enrolledCount).toBe(0);
    // With no enrollments left, the section can now go.
    expect((await api.del(`/sections/${sectionId}`)).status).toBe(204);
  });

  it("moves a student to another section of the same year", async () => {
    const { api } = await adminClient("Move School", "move@school.test");
    const { yearId, classId, sectionId } = await createStructure(api);
    const b = await api.post("/sections", { classId, name: "B" });
    const studentId = await addStudent(api, "S-600");
    const enrollment = await api.post("/enrollments", {
      studentId,
      academicYearId: yearId,
      sectionId,
    });
    const moved = await api.patch(`/enrollments/${enrollment.body.data._id}`, {
      sectionId: b.body.data._id,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.data.sectionId).toBe(b.body.data._id);
  });
});

describe("school setup — people", () => {
  it("unassigns a deleted teacher and ends their access", async () => {
    const { school, api } = await adminClient(
      "Staffing School",
      "staffing@school.test"
    );
    const { classId, sectionId } = await createStructure(api);
    const { teacher, user } = await makeTeacher(school._id, "tara@school.test");

    expect(
      (
        await api.patch(`/sections/${sectionId}`, {
          teacherId: teacher._id.toString(),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await api.patch(`/classes/${classId}`, {
          classTeacherId: teacher._id.toString(),
        })
      ).status
    ).toBe(200);

    const listed = await api.get("/teachers");
    expect(listed.body.data[0].assignments).toEqual({
      classes: ["Grade 9"],
      sections: ["Grade 9 · A"],
    });

    expect((await api.del(`/teachers/${teacher._id.toString()}`)).status).toBe(
      204
    );
    expect((await Section.findById(sectionId))?.teacherId).toBeNull();
    expect(
      await UserRole.countDocuments({ userId: user._id, schoolId: school._id })
    ).toBe(0);

    const audit = await AuditLog.findOne({ action: "teacher.delete" });
    expect(audit?.after).toMatchObject({
      unassignedSections: 1,
      accessRevoked: true,
    });
  });

  it("clears a class teacher with null", async () => {
    const { school, api } = await adminClient(
      "Unassign School",
      "unassign@school.test"
    );
    const { classId } = await createStructure(api);
    const { teacher } = await makeTeacher(school._id, "una@school.test");
    await api.patch(`/classes/${classId}`, {
      classTeacherId: teacher._id.toString(),
    });
    const cleared = await api.patch(`/classes/${classId}`, {
      classTeacherId: null,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.classTeacherId).toBeNull();
  });

  it("keeps Student.parentIds mirrored when a parent's children change", async () => {
    const { api } = await adminClient("Family School", "family@school.test");
    const a = await addStudent(api, "S-700", "Ana");
    const b = await addStudent(api, "S-701", "Ben");
    const parent = await api.post("/parents", {
      firstName: "Pat",
      lastName: "Parent",
      childIds: [a],
    });
    expect(parent.status).toBe(201);
    const parentId = parent.body.data._id as string;

    await api.patch(`/parents/${parentId}`, { childIds: [b] });
    const [ana, ben] = await Promise.all([
      Student.findById(a),
      Student.findById(b),
    ]);
    expect(ana?.parentIds.map(String)).not.toContain(parentId);
    expect(ben?.parentIds.map(String)).toContain(parentId);

    const listed = await api.get("/parents");
    expect(listed.body.data[0].children).toEqual([
      { _id: b, name: "Ben Sterling", admissionNumber: "S-701" },
    ]);
  });

  it("scopes the attendance summary to a teacher's own sections", async () => {
    const { school, api } = await adminClient(
      "Scope School",
      "scope@school.test"
    );
    const { classId, sectionId } = await createStructure(api);
    await api.post("/sections", { classId, name: "B" });
    const { teacher, user, password } = await makeTeacher(
      school._id,
      "own@school.test"
    );
    await api.patch(`/sections/${sectionId}`, {
      teacherId: teacher._id.toString(),
    });

    const { agent, csrf } = await login(user.email, password);
    const res = await client(agent, csrf).get(
      "/attendance/summary?date=2026-09-01"
    );
    expect(res.status).toBe(200);
    expect(
      res.body.data.sections.map((s: { sectionId: string }) => s.sectionId)
    ).toEqual([sectionId]);
  });
});

describe("school setup — tenant isolation", () => {
  it("never resolves another school's class, section, or teacher", async () => {
    const a = await adminClient("School A", "a@school.test");
    const b = await adminClient("School B", "b@school.test");
    const bStructure = await createStructure(b.api);
    const aStructure = await createStructure(a.api);
    const { teacher: bTeacher } = await makeTeacher(
      b.school._id,
      "bteach@school.test"
    );

    expect((await a.api.get(`/classes/${bStructure.classId}`)).status).toBe(
      404
    );
    expect((await a.api.get(`/sections/${bStructure.sectionId}`)).status).toBe(
      404
    );
    expect(
      (
        await a.api.patch(`/classes/${aStructure.classId}`, {
          classTeacherId: bTeacher._id.toString(),
        })
      ).status
    ).toBe(404);

    const studentId = await addStudent(a.api, "S-800");
    const enrollment = await a.api.post("/enrollments", {
      studentId,
      academicYearId: aStructure.yearId,
      sectionId: aStructure.sectionId,
    });
    const hijack = await a.api.patch(
      `/enrollments/${enrollment.body.data._id}`,
      {
        sectionId: bStructure.sectionId,
      }
    );
    expect(hijack.status).toBe(404);

    const summary = await a.api.get("/attendance/summary?date=2026-09-01");
    expect(
      summary.body.data.sections.map((s: { sectionId: string }) => s.sectionId)
    ).toEqual([aStructure.sectionId]);
  });
});

describe("role sync", () => {
  it("adds newly introduced permissions to schools approved earlier", async () => {
    const { school } = await makeActiveSchool({
      name: "Old School",
      adminEmail: "old@school.test",
    });
    const role = await Role.findOne({
      key: "school_admin",
      schoolId: school._id,
    });
    const perm = await Permission.findOne({ key: "remark:read:all" });
    // Simulate a school approved before the permission existed.
    await RolePermission.deleteOne({
      roleId: role!._id,
      permissionId: perm!._id,
    });

    const result = await syncExistingTenantRoles();
    expect(result.schools).toBeGreaterThanOrEqual(1);
    expect(
      await RolePermission.countDocuments({
        roleId: role!._id,
        permissionId: perm!._id,
      })
    ).toBe(1);
  });
});
