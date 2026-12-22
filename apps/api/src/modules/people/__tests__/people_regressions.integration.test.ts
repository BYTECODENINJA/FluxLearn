// Regressions: deleting a student ends their sign-in, a withdrawn student can
// be re-enrolled in the same year, duplicate employee IDs leave no orphan
// account, and section capacity 0 means "no limit" everywhere.

import { describe, it, expect } from "vitest";
import request from "supertest";
import {
  AcademicYear,
  AuditLog,
  Class,
  Enrollment,
  Role,
  Section,
  Staff,
  Student,
  Teacher,
  User,
  UserRole,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeMember } from "../../../test/factories.js";

bootIntegrationSuite();

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken as string };
}

async function seed() {
  const a = await makeActiveSchool({
    name: "Alpha",
    adminEmail: "admin@alpha.test",
  });
  const by = {
    createdBy: a.admin._id,
    updatedBy: a.admin._id,
    schoolId: a.school._id,
  };
  const year = await AcademicYear.create({
    ...by,
    name: "2026-2027",
    startDate: new Date("2026-06-01"),
    endDate: new Date("2027-05-31"),
    isCurrent: true,
  });
  const cls = await Class.create({
    ...by,
    academicYearId: year._id,
    name: "Grade 3",
  });
  const section = await Section.create({
    ...by,
    classId: cls._id,
    name: "A",
    capacity: 30,
  });
  const student = await Student.create({
    ...by,
    admissionNumber: "S-1",
    firstName: "Kofi",
    lastName: "Mensah",
  });
  const admin = await login(a.admin.email, a.adminPassword);
  return { a, by, year, cls, section, student, admin };
}

describe("DELETE /students/:id", () => {
  it("removes the student's sign-in role at this school", async () => {
    const s = await seed();
    const acc = await makeMember({
      schoolId: s.a.school._id,
      role: "student",
      email: "kofi@alpha.test",
    });
    await Student.updateOne(
      { _id: s.student._id },
      { $set: { userId: acc.user._id } }
    );
    const studentRole = await Role.findOne({
      key: "student",
      schoolId: s.a.school._id,
    });

    const res = await s.admin.agent
      .delete(`/api/v1/students/${s.student._id.toString()}`)
      .set("x-csrf-token", s.admin.csrf);
    expect(res.status).toBe(204);
    expect(
      await UserRole.countDocuments({
        userId: acc.user._id,
        roleId: studentRole!._id,
      })
    ).toBe(0);
    const audit = await AuditLog.findOne({ action: "student.delete" });
    expect(audit?.after).toMatchObject({ accessRevoked: true });

    const signIn = await request((await startTestEnv()).app)
      .post("/api/v1/auth/login")
      .send({ email: acc.user.email, password: acc.password });
    expect(signIn.body.data?.schoolId ?? null).not.toBe(
      s.a.school._id.toString()
    );
  });
});

describe("POST /enrollments", () => {
  it("re-enrolls a withdrawn student in the same academic year", async () => {
    const s = await seed();
    const body = {
      studentId: s.student._id.toString(),
      academicYearId: s.year._id.toString(),
      sectionId: s.section._id.toString(),
    };
    const first = await s.admin.agent
      .post("/api/v1/enrollments")
      .set("x-csrf-token", s.admin.csrf)
      .send(body);
    expect(first.status).toBe(201);
    const withdraw = await s.admin.agent
      .patch(`/api/v1/enrollments/${first.body.data._id as string}`)
      .set("x-csrf-token", s.admin.csrf)
      .send({ status: "withdrawn" });
    expect(withdraw.status).toBe(200);

    const again = await s.admin.agent
      .post("/api/v1/enrollments")
      .set("x-csrf-token", s.admin.csrf)
      .send({ ...body, rollNumber: "7" });
    expect(again.status).toBe(201);
    expect(again.body.data.status).toBe("active");
    expect(again.body.data.rollNumber).toBe("7");
    expect(again.body.data.endedAt).toBeNull();
    expect(await Enrollment.countDocuments({ studentId: s.student._id })).toBe(
      1
    );
    expect(
      await AuditLog.countDocuments({ action: "enrollment.reactivate" })
    ).toBe(1);

    // An active enrollment is still a duplicate.
    const dup = await s.admin.agent
      .post("/api/v1/enrollments")
      .set("x-csrf-token", s.admin.csrf)
      .send(body);
    expect(dup.status).toBe(409);
  });
});

describe("duplicate employee IDs", () => {
  it("refuses a teacher before creating any account", async () => {
    const s = await seed();
    const existing = await makeMember({
      schoolId: s.a.school._id,
      role: "teacher",
      email: "grace@alpha.test",
    });
    await Teacher.create({
      ...s.by,
      userId: existing.user._id,
      employeeId: "T-1",
      firstName: "Grace",
      lastName: "M",
    });
    const users = await User.countDocuments();
    const roles = await UserRole.countDocuments();

    const res = await s.admin.agent
      .post("/api/v1/teachers")
      .set("x-csrf-token", s.admin.csrf)
      .send({
        employeeId: "T-1",
        firstName: "Dup",
        lastName: "Teacher",
        email: "dup@alpha.test",
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
    expect(await User.countDocuments()).toBe(users);
    expect(await UserRole.countDocuments()).toBe(roles);
    expect(await User.findOne({ email: "dup@alpha.test" })).toBeNull();
  });

  it("refuses a staff member before creating any account (soft-deleted IDs count)", async () => {
    const s = await seed();
    await Staff.create({
      ...s.by,
      employeeId: "S-1",
      firstName: "Old",
      lastName: "Staff",
      deletedAt: new Date(),
    });
    const users = await User.countDocuments();

    const res = await s.admin.agent
      .post("/api/v1/staff")
      .set("x-csrf-token", s.admin.csrf)
      .send({
        employeeId: "S-1",
        firstName: "Dup",
        lastName: "Staff",
        email: "dup@alpha.test",
      });
    expect(res.status).toBe(409);
    expect(await User.countDocuments()).toBe(users);
  });

  it("still creates a teacher with a free employee ID", async () => {
    const s = await seed();
    const res = await s.admin.agent
      .post("/api/v1/teachers")
      .set("x-csrf-token", s.admin.csrf)
      .send({
        employeeId: "T-9",
        firstName: "New",
        lastName: "Teacher",
        email: "new@alpha.test",
      });
    expect(res.status).toBe(201);
    expect(await User.countDocuments({ email: "new@alpha.test" })).toBe(1);
  });
});

describe("section capacity 0 = no limit", () => {
  it("lets enrollments into an unlimited section, and still refuses a full one", async () => {
    const s = await seed();
    const open = await Section.create({
      ...s.by,
      classId: s.cls._id,
      name: "Open",
      capacity: 0,
    });
    const full = await Section.create({
      ...s.by,
      classId: s.cls._id,
      name: "Full",
      capacity: 1,
    });
    await Enrollment.create({
      ...s.by,
      studentId: s.student._id,
      academicYearId: s.year._id,
      sectionId: full._id,
      status: "active",
    });

    const extra = await Student.create({
      ...s.by,
      admissionNumber: "S-2",
      firstName: "Ama",
      lastName: "Applicant",
    });

    const toOpen = await s.admin.agent
      .post("/api/v1/enrollments")
      .set("x-csrf-token", s.admin.csrf)
      .send({
        studentId: extra._id.toString(),
        academicYearId: s.year._id.toString(),
        sectionId: open._id.toString(),
      });
    expect(toOpen.status).toBe(201);

    const another = await Student.create({
      ...s.by,
      admissionNumber: "S-3",
      firstName: "Abena",
      lastName: "Applicant",
    });
    const toFull = await s.admin.agent
      .post("/api/v1/enrollments")
      .set("x-csrf-token", s.admin.csrf)
      .send({
        studentId: another._id.toString(),
        academicYearId: s.year._id.toString(),
        sectionId: full._id.toString(),
      });
    expect(toFull.status).toBe(409);
    expect(toFull.body.error.message).toMatch(/full/u);
  });
});

describe("PATCH /students/:id with personal data", () => {
  it("encrypts an edited phone and address (updateOne used to fail with a CastError)", async () => {
    const s = await seed();
    const id = s.student._id.toString();
    const edit = await s.admin.agent
      .patch(`/api/v1/students/${id}`)
      .set("x-csrf-token", s.admin.csrf)
      .send({ phone: "+1 555 030 9999", address: "12 Elm Street" });
    expect(edit.status).toBe(200);
    expect(edit.body.data).toMatchObject({
      phone: "+1 555 030 9999",
      address: "12 Elm Street",
    });

    const raw = await Student.findById(id).lean();
    expect(JSON.stringify(raw?.phone)).not.toContain("9999");
    expect(JSON.stringify(raw?.address)).not.toContain("Elm Street");

    const fetched = await s.admin.agent.get(`/api/v1/students/${id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data).toMatchObject({
      phone: "+1 555 030 9999",
      address: "12 Elm Street",
    });
  });
});
