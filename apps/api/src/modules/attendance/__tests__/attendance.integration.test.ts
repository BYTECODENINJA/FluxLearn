import { describe, it, expect } from "vitest";
import request from "supertest";
import { type Types } from "mongoose";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";
import {
  AcademicYear,
  Class,
  Section,
  Student,
  Enrollment,
  AuditLog,
} from "@fluxlearn/db";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

async function loggedInAdmin(email: string, password: string) {
  const agent = request.agent(await app());
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken };
}

async function seedSectionWithStudent(
  schoolId: Types.ObjectId,
  adminId: Types.ObjectId
) {
  const year = await AcademicYear.create({
    schoolId,
    name: "2026-2027",
    startDate: new Date("2026-06-01"),
    endDate: new Date("2027-05-31"),
    isCurrent: true,
    createdBy: adminId,
    updatedBy: adminId,
  });
  const cls = await Class.create({
    schoolId,
    academicYearId: year._id,
    name: "Grade 9",
    subjectIds: [],
    createdBy: adminId,
    updatedBy: adminId,
  });
  const section = await Section.create({
    schoolId,
    classId: cls._id,
    name: "A",
    capacity: 40,
    createdBy: adminId,
    updatedBy: adminId,
  });
  const student = await Student.create({
    schoolId,
    admissionNumber: "S-100",
    firstName: "Sam",
    lastName: "Sterling",
    gender: "unspecified",
    parentIds: [],
    createdBy: adminId,
    updatedBy: adminId,
  });
  await Enrollment.create({
    schoolId,
    studentId: student._id,
    academicYearId: year._id,
    sectionId: section._id,
    status: "active",
    enrolledAt: new Date(),
    createdBy: adminId,
    updatedBy: adminId,
  });

  return { year, cls, section, student };
}

describe("attendance - bulk mark + cross-tenant isolation", () => {
  it("upserts attendance and is idempotent on a second call", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const seeded = await seedSectionWithStudent(a.school._id, a.admin._id);

    const date = "2026-05-14";
    const body = {
      date,
      sectionId: seeded.section._id.toString(),
      entries: [
        {
          studentId: seeded.student._id.toString(),
          status: "present",
          note: "",
        },
      ],
    };
    const first = await agent
      .post("/api/v1/attendance")
      .set("x-csrf-token", csrf)
      .send(body);
    expect(first.status).toBe(200);
    expect(first.body.data.upserted + first.body.data.modified).toBe(1);

    // Second call with status=late: should not upsert, should modify.
    const second = await agent
      .post("/api/v1/attendance")
      .set("x-csrf-token", csrf)
      .send({
        ...body,
        entries: [
          {
            studentId: seeded.student._id.toString(),
            status: "late",
            note: "Bus delayed",
          },
        ],
      });
    expect(second.status).toBe(200);
    expect(second.body.data.upserted).toBe(0);
    expect(second.body.data.modified).toBe(1);

    // Audit log captured both mark events.
    const audits = await AuditLog.find({
      action: "attendance.mark",
      schoolId: a.school._id,
    });
    expect(audits.length).toBe(2);
  });

  it("refuses attendance reads on another school's section (404)", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const b = await makeActiveSchool({
      name: "Beta Academy",
      adminEmail: "bob@beta.test",
    });
    const seededB = await seedSectionWithStudent(b.school._id, b.admin._id);

    const { agent } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const res = await agent
      .get("/api/v1/attendance")
      .query({ date: "2026-05-14", sectionId: seededB.section._id.toString() });
    expect(res.status).toBe(404);
  });
});
