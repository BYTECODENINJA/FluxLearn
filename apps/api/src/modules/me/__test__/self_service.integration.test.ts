// Own-scope access: students, parents and teachers see only their
// own slice; school-wide numbers stay with staff who hold the permission.
import { describe, it, expect } from "vitest";
import request from "supertest";
import type { Types } from "mongoose";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeMember } from "../../../test/factories.js";
import {
  AcademicYear,
  AttendanceRecord,
  Class,
  Enrollment,
  Parent,
  Remark,
  Section,
  Student,
  Teacher,
  AuditLog,
  RefreshToken,
  User,
} from "@fluxlearn/db";

bootIntegrationSuite();

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken as string };
}

async function seedSchool() {
  const a = await makeActiveSchool({
    name: "Alpha Academy",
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
    subjectIds: [],
  });

  const teacherAcc = await makeMember({
    schoolId: a.school._id,
    role: "teacher",
    email: "t@alpha.test",
  });
  const teacher = await Teacher.create({
    ...by,
    userId: teacherAcc.user._id,
    employeeId: "T-1",
    firstName: "Grace",
    lastName: "Mensah",
    subjectIds: [],
  });
  const mine = await Section.create({
    ...by,
    classId: cls._id,
    name: "A",
    teacherId: teacher._id,
  });
  const other = await Section.create({ ...by, classId: cls._id, name: "B" });

  const studentAcc = await makeMember({
    schoolId: a.school._id,
    role: "student",
    email: "s@alpha.test",
  });
  const parentAcc = await makeMember({
    schoolId: a.school._id,
    role: "parent",
    email: "p@alpha.test",
  });
  const parent = await Parent.create({
    ...by,
    userId: parentAcc.user._id,
    firstName: "Pat",
    lastName: "Parent",
    relation: "mother",
    childIds: [],
  });
  const child = await Student.create({
    ...by,
    userId: studentAcc.user._id,
    admissionNumber: "S-1",
    firstName: "Kofi",
    lastName: "Parent",
    gender: "male",
    parentIds: [parent._id],
  });
  const stranger = await Student.create({
    ...by,
    admissionNumber: "S-2",
    firstName: "Other",
    lastName: "Kid",
    gender: "female",
    parentIds: [],
  });
  await Parent.updateOne(
    { _id: parent._id },
    { $set: { childIds: [child._id] } }
  );
  const enrol = (studentId: Types.ObjectId, sectionId: Types.ObjectId) =>
    Enrollment.create({
      ...by,
      studentId,
      academicYearId: year._id,
      sectionId,
      status: "active",
    });
  await enrol(child._id, mine._id);
  await enrol(stranger._id, other._id);

  const day = new Date(Date.UTC(2026, 9, 5));
  for (const [studentId, sectionId] of [
    [child._id, mine._id],
    [stranger._id, other._id],
  ] as const) {
    await AttendanceRecord.create({
      ...by,
      date: day,
      sectionId,
      classId: cls._id,
      academicYearId: year._id,
      studentId,
      status: "present",
    });
  }
  await Remark.create({
    ...by,
    studentId: child._id,
    type: "general",
    visibility: "private",
    body: "Staff only note",
    authorId: teacherAcc.user._id,
  });
  await Remark.create({
    ...by,
    studentId: child._id,
    type: "academic",
    visibility: "parent",
    body: "Great progress in reading",
    authorId: teacherAcc.user._id,
  });
  await Remark.create({
    ...by,
    studentId: stranger._id,
    type: "behavior",
    visibility: "public",
    body: "About another child",
    authorId: a.admin._id,
  });

  return { a, teacherAcc, studentAcc, parentAcc, child, stranger, mine, other };
}

describe("dashboard summary is gated by permission", () => {
  it("hides school-wide finance and counts from students", async () => {
    const s = await seedSchool();
    const { agent } = await login("s@alpha.test", s.studentAcc.password);
    const res = await agent.get("/api/v1/dashboard/summary");
    expect(res.status).toBe(200);
    expect(res.body.data.counts).toBeNull();
    expect(res.body.data.finance).toBeNull();
    expect(res.body.data.attendance).toBeNull();
    expect(res.body.data.feesTrend).toEqual([]);
  });

  it("still gives the school admin everything", async () => {
    const s = await seedSchool();
    const { agent } = await login("admin@alpha.test", s.a.adminPassword);
    const res = await agent.get("/api/v1/dashboard/summary");
    expect(res.body.data.counts.students).toBe(2);
    expect(res.body.data.finance).not.toBeNull();
  });
});

describe("/me", () => {
  it("summary shows a parent their own child only", async () => {
    const s = await seedSchool();
    const { agent } = await login("p@alpha.test", s.parentAcc.password);
    const res = await agent.get("/api/v1/me/summary");
    expect(res.status).toBe(200);
    expect(res.body.data.links.parent).toBe(true);
    expect(res.body.data.children).toHaveLength(1);
    expect(res.body.data.children[0]._id).toBe(s.child._id.toString());
  });

  it("sections lists only the teacher's own sections", async () => {
    const s = await seedSchool();
    const { agent } = await login("t@alpha.test", s.teacherAcc.password);
    const res = await agent.get("/api/v1/me/sections");
    expect(res.status).toBe(200);
    expect(res.body.data.map((x: { _id: string }) => x._id)).toEqual([
      s.mine._id.toString(),
    ]);
  });

  it("changes the password, checks the current one, and audits it", async () => {
    const s = await seedSchool();
    const { agent, csrf } = await login("s@alpha.test", s.studentAcc.password);
    const wrong = await agent
      .post("/api/v1/me/password")
      .set("x-csrf-token", csrf)
      .send({ currentPassword: "nope", newPassword: "NewSecret123" });
    expect(wrong.status).toBe(400);
    const okRes = await agent
      .post("/api/v1/me/password")
      .set("x-csrf-token", csrf)
      .send({
        currentPassword: s.studentAcc.password,
        newPassword: "NewSecret123",
      });
    expect(okRes.status).toBe(200);
    expect(
      await AuditLog.countDocuments({ action: "auth.password.change" })
    ).toBe(1);
    // This device keeps its session.
    expect(
      await RefreshToken.countDocuments({
        userId: s.studentAcc.user._id,
        revokedAt: null,
      })
    ).toBe(1);
  });
});

describe("/student-records", () => {
  it("parent reads their child's parent-visible remarks, never private ones", async () => {
    const s = await seedSchool();
    const { agent } = await login("p@alpha.test", s.parentAcc.password);
    const res = await agent.get(
      `/api/v1/student-records/${s.child._id.toString()}/remarks`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.map((r: { body: string }) => r.body)).toEqual([
      "Great progress in reading",
    ]);
  });

  it("parent gets 404 for a student who isn't theirs", async () => {
    const s = await seedSchool();
    const { agent } = await login("p@alpha.test", s.parentAcc.password);
    const res = await agent.get(
      `/api/v1/student-records/${s.stranger._id.toString()}/attendance`
    );
    expect(res.status).toBe(404);
  });

  it("teacher reads attendance for their own student but not another section's", async () => {
    const s = await seedSchool();
    const { agent } = await login("t@alpha.test", s.teacherAcc.password);
    const mine = await agent
      .get(`/api/v1/student-records/${s.child._id.toString()}/attendance`)
      .query({ from: "2026-10-01", to: "2026-10-31" });
    expect(mine.status).toBe(200);
    expect(mine.body.data.summary.total).toBe(1);
    const other = await agent.get(
      `/api/v1/student-records/${s.stranger._id.toString()}/attendance`
    );
    expect(other.status).toBe(403);
  });
});

describe("own-scope list endpoints", () => {
  it("attendance history returns only the student's own rows", async () => {
    const s = await seedSchool();
    const { agent } = await login("s@alpha.test", s.studentAcc.password);
    const res = await agent.get("/api/v1/attendance/history");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].studentId).toBe(s.child._id.toString());
  });

  it("remarks list returns only the teacher's own students", async () => {
    const s = await seedSchool();
    const { agent } = await login("t@alpha.test", s.teacherAcc.password);
    const res = await agent.get("/api/v1/remarks");
    expect(res.status).toBe(200);
    const students = new Set(
      res.body.data.map((r: { studentId: string }) => r.studentId)
    );
    expect([...students]).toEqual([s.child._id.toString()]);
  });

  it("a teacher can't write a remark about a student they don't teach", async () => {
    const s = await seedSchool();
    const { agent, csrf } = await login("t@alpha.test", s.teacherAcc.password);
    const res = await agent
      .post("/api/v1/remarks")
      .set("x-csrf-token", csrf)
      .send({
        studentId: s.stranger._id.toString(),
        type: "general",
        body: "Not mine",
      });
    expect(res.status).toBe(403);
  });
});

describe("members & roles", () => {
  it("school admin grants and revokes accountant; never school_admin", async () => {
    const s = await seedSchool();
    const { agent, csrf } = await login("admin@alpha.test", s.a.adminPassword);
    const id = s.teacherAcc.user._id.toString();
    const grant = await agent
      .post(`/api/v1/members/${id}/roles`)
      .set("x-csrf-token", csrf)
      .send({ role: "accountant" });
    expect(grant.status).toBe(201);
    expect(grant.body.data.roles).toEqual(
      expect.arrayContaining(["teacher", "accountant"])
    );

    const bad = await agent
      .post(`/api/v1/members/${id}/roles`)
      .set("x-csrf-token", csrf)
      .send({ role: "school_admin" });
    expect(bad.status).toBe(400);
    const revoke = await agent
      .delete(`/api/v1/members/${id}/roles/accountant`)
      .set("x-csrf-token", csrf);
    expect(revoke.status).toBe(204);
    expect(
      await AuditLog.countDocuments({
        action: { $in: ["user_role.grant", "user_role.revoke"] },
      })
    ).toBe(2);
  });
  it("a teacher cannot manage roles", async () => {
    const s = await seedSchool();
    const { agent } = await login("t@alpha.test", s.teacherAcc.password);
    const res = await agent.get("/api/v1/members");
    expect(res.status).toBe(403);
  });
  it("saves, encrypts and clears the profile phone", async () => {
    const s = await seedSchool();
    const { agent, csrf } = await login("t@alpha.test", s.teacherAcc.password);
    const saved = await agent
      .patch("/api/v1/me/profile")
      .set("x-csrf-token", csrf)
      .send({ firstName: "Grace", lastName: "Mensah", phone: "+1 555 0199" });
    expect(saved.status).toBe(200);
    const stored = await User.findById(s.teacherAcc.user._id).lean();
    // Stored as an EncryptedField, never the plaintext.
    expect(JSON.stringify(stored?.phone)).not.toContain("555");
    const me = await agent.get("/api/v1/me/profile");
    expect(me.body.data.phone).toBe("+1 555 0199");
    const cleared = await agent
      .patch("/api/v1/me/profile")
      .set("x-csrf-token", csrf)
      .send({ phone: "" });
    expect(cleared.status).toBe(200);
    expect((await agent.get("/api/v1/me/profile")).body.data.phone).toBeNull();
  });
});
