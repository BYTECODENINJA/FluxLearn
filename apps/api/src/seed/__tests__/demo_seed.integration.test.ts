// The demo seed against a real (in-memory) MongoDB, checked through the API
// the way a presenter would use it: sign in as each role and look around.

import { describe, it, expect } from "vitest";
import request from "supertest";
import {
  AcademicYear,
  AuditLog,
  Role,
  School,
  Student,
  Teacher,
  User,
  UserRole,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../test/setup.js";
import { makeActiveSchool, makeMember } from "../../test/factories.js";
import { DemoAlreadySeededError, runDemoSeed } from "../run_demo_seed.js";
import { DEMO_DEFAULT_PASSWORD } from "../demo_school.js";

bootIntegrationSuite();

const PASSWORD = DEMO_DEFAULT_PASSWORD;

async function signIn(email: string) {
  const agent = request.agent((await startTestEnv()).app);
  const res = await agent
    .post("/api/v1/auth/login")
    .send({ email, password: PASSWORD });
  expect(res.status, `${email}: ${JSON.stringify(res.body)}`).toBe(200);
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken as string };
}

const today = () => new Date().toISOString().slice(0, 10);

describe("demo seed", () => {
  it("builds a working school every role can sign in to", async () => {
    const result = await runDemoSeed({
      reset: false,
      password: PASSWORD,
      students: 100,
    });
    expect(result.counts.students).toBe(100);
    expect(await Student.countDocuments()).toBe(100);

    // School admin sees the whole school.
    const admin = await signIn("admin@greenfield.example");
    const summary = await admin.agent.get("/api/v1/dashboard/summary");
    expect(summary.status).toBe(200);
    expect(summary.body.data.counts).toMatchObject({
      students: 100,
      classes: 10,
      sections: 20,
    });
    expect(summary.body.data.setup.enrolledStudents).toBe(100);
    const overview = await admin.agent.get(
      `/api/v1/attendance/summary?date=${today()}`
    );
    expect(overview.body.data.totals.sections).toBe(20);
    expect(overview.body.data.totals.sectionsComplete).toBe(16);
    const students = await admin.agent.get("/api/v1/students?pageSize=5");
    expect(students.body.meta.pagination.total).toBe(100);
    expect(students.body.data[0].enrollment.className).toMatch(/^Grade /u);
    const invoices = await admin.agent.get("/api/v1/fee-invoices?pageSize=5");
    expect(invoices.status).toBe(200);
    expect(invoices.body.meta.pagination.total).toBeGreaterThan(0);

    // The demo teacher only sees the sections they lead (Grade 3 A + B as
    // class teacher).
    const teacher = await signIn("teacher@greenfield.example");
    const mine = await teacher.agent.get(
      `/api/v1/attendance/summary?date=${today()}`
    );
    expect(mine.status).toBe(200);
    expect(
      mine.body.data.sections.map((s: { className: string }) => s.className)
    ).toEqual(["Grade 3", "Grade 3"]);

    // Accountant, principal, parent, student, and staff can all sign in.
    for (const email of [
      "accountant@greenfield.example",
      "principal@greenfield.example",
      "viceprincipal@greenfield.example",
      "parent@greenfield.example",
      "student@greenfield.example",
      "staff@greenfield.example",
    ]) {
      await signIn(email);
    }

    // Super admin sees four schools and can approve a pending one.
    const sa = await signIn("superadmin@fluxlearn.example");
    const schools = await sa.agent.get("/api/v1/platform/schools");
    expect(schools.status).toBe(200);
    expect(schools.body.data).toHaveLength(4);
    const riverside = await School.findOne({ name: "Riverside Academy" });
    const approve = await sa.agent
      .post(`/api/v1/platform/schools/${riverside!._id.toString()}/approve`)
      .set("x-csrf-token", sa.csrf)
      .send({});
    expect(approve.status).toBe(200);
    await signIn("owner@riverside.example");

    expect(await AuditLog.countDocuments({ action: "seed.demo" })).toBe(1);
  });

  it("refuses to seed twice, and --reset replaces the demo data cleanly", async () => {
    await runDemoSeed({ reset: false, password: PASSWORD, students: 40 });
    const users = await User.countDocuments();

    await expect(
      runDemoSeed({ reset: false, password: PASSWORD, students: 40 })
    ).rejects.toBeInstanceOf(DemoAlreadySeededError);

    const again = await runDemoSeed({
      reset: true,
      password: PASSWORD,
      students: 40,
    });
    expect(again.removed?.schools).toBe(4);
    expect(await User.countDocuments()).toBe(users);
    expect(await Student.countDocuments()).toBe(40);
    expect(await School.countDocuments()).toBe(4);
    await signIn("admin@greenfield.example");
  });

  it("--reset also removes a school built by hand on a reserved domain (the tutorial's)", async () => {
    await runDemoSeed({ reset: false, password: PASSWORD, students: 40 });
    // Sunrise Academy, as the tutorial builds it in the app.
    const sunrise = await makeActiveSchool({
      name: "Sunrise Academy",
      adminEmail: "owner@sunrise.example",
    });
    const by = { schoolId: sunrise.school._id, createdBy: sunrise.admin._id };
    await AcademicYear.create({
      ...by,
      name: "2026-2027",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2027-06-30"),
      isCurrent: true,
    });
    const teacher = await makeMember({
      schoolId: sunrise.school._id,
      role: "teacher",
      email: "teacher@sunrise.example",
    });
    await Teacher.create({
      ...by,
      userId: teacher.user._id,
      employeeId: "SUN-T001",
      firstName: "Omar",
      lastName: "Farouk",
    });
    // A member on an ordinary domain keeps their account, not the membership.
    const outsider = await makeMember({
      schoolId: sunrise.school._id,
      role: "parent",
      email: "parent@real-family.test",
    });
    // A rejected application: the owner is soft-deleted, the school stays.
    const applicant = await User.create({
      email: "applicant@sunrise.example",
      firstName: "Ana",
      lastName: "Applicant",
      isActive: false,
      isPlatformUser: false,
      emailVerifiedAt: null,
      deletedAt: new Date(),
    });
    await School.create({
      name: "Sunrise Annex",
      type: "school",
      address: "2 Sunrise Road",
      contactEmail: "applicant@sunrise.example",
      contactPhone: "+1 555 0101",
      expectedStudentCount: 50,
      status: "rejected",
      ownerUserId: applicant._id,
    });

    const again = await runDemoSeed({
      reset: true,
      password: PASSWORD,
      students: 40,
    });
    expect(again.removed?.schools).toBe(6);
    expect(
      await School.countDocuments({ name: /^Sunrise/u, _includeDeleted: true })
    ).toBe(0);
    expect(
      await User.countDocuments({
        email: /@sunrise\.example$/u,
        _includeDeleted: true,
      })
    ).toBe(0);
    expect(await Teacher.countDocuments({ schoolId: sunrise.school._id })).toBe(
      0
    );
    expect(
      await AcademicYear.countDocuments({ schoolId: sunrise.school._id })
    ).toBe(0);
    expect(await Role.countDocuments({ schoolId: sunrise.school._id })).toBe(0);
    expect(
      await UserRole.countDocuments({ schoolId: sunrise.school._id })
    ).toBe(0);
    expect(await User.countDocuments({ _id: outsider.user._id })).toBe(1);
    expect(await School.countDocuments()).toBe(4);
    await signIn("admin@greenfield.example");
  });

  it("leaves non-demo schools and accounts alone on --reset", async () => {
    await runDemoSeed({ reset: false, password: PASSWORD, students: 40 });
    const realOwner = await User.create({
      email: "owner@real-school.test",
      firstName: "Real",
      lastName: "Owner",
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await School.create({
      name: "Real School",
      type: "school",
      address: "1 Real Road",
      contactEmail: "owner@real-school.test",
      contactPhone: "+1 555 0000",
      expectedStudentCount: 10,
      status: "active",
      ownerUserId: realOwner._id,
    });
    await runDemoSeed({ reset: true, password: PASSWORD, students: 40 });
    expect(await School.countDocuments({ name: "Real School" })).toBe(1);
    expect(await User.countDocuments({ email: "owner@real-school.test" })).toBe(
      1
    );
  });
});
