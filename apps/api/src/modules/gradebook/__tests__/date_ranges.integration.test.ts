// PATCHing an exam or an academic year can't leave it ending before it starts,
// whether the PATCH sends both dates or only one.

import { describe, it, expect } from "vitest";
import request from "supertest";
import { AcademicYear, Exam } from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";

bootIntegrationSuite();

async function seed() {
  const a = await makeActiveSchool({
    name: "Alpha",
    adminEmail: "admin@alpha.test",
  });
  const by = {
    schoolId: a.school._id,
    createdBy: a.admin._id,
    updatedBy: a.admin._id,
  };
  const year = await AcademicYear.create({
    ...by,
    name: "2026-2027",
    startDate: new Date("2026-06-01"),
    endDate: new Date("2027-05-31"),
  });
  const exam = await Exam.create({
    ...by,
    academicYearId: year._id,
    name: "Final",
    startDate: new Date("2026-12-01"),
    endDate: new Date("2026-12-10"),
    maxMarks: 100,
  });
  const agent = request.agent((await startTestEnv()).app);
  await agent
    .post("/api/v1/auth/login")
    .send({ email: a.admin.email, password: a.adminPassword });
  const csrf = (await agent.get("/api/v1/auth/csrf")).body.data
    .csrfToken as string;
  return { year, exam, agent, csrf };
}

describe("PATCH /exams/:id", () => {
  it("refuses reversed dates in one PATCH", async () => {
    const s = await seed();
    const res = await s.agent
      .patch(`/api/v1/exams/${s.exam._id.toString()}`)
      .set("x-csrf-token", s.csrf)
      .send({ startDate: "2026-12-20", endDate: "2026-12-05" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("refuses an end date before the stored start date", async () => {
    const s = await seed();
    const res = await s.agent
      .patch(`/api/v1/exams/${s.exam._id.toString()}`)
      .set("x-csrf-token", s.csrf)
      .send({ endDate: "2026-11-15" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.fieldErrors.endDate).toBeDefined();
    const stored = await Exam.findById(s.exam._id);
    expect(stored!.endDate.toISOString()).toBe("2026-12-10T00:00:00.000Z");
  });

  it("accepts a valid single-date change", async () => {
    const s = await seed();
    const res = await s.agent
      .patch(`/api/v1/exams/${s.exam._id.toString()}`)
      .set("x-csrf-token", s.csrf)
      .send({ endDate: "2026-12-01" });
    expect(res.status).toBe(200);
  });
});

describe("PATCH /academic-years/:id", () => {
  it("refuses a start date after the stored end date", async () => {
    const s = await seed();
    const res = await s.agent
      .patch(`/api/v1/academic-years/${s.year._id.toString()}`)
      .set("x-csrf-token", s.csrf)
      .send({ startDate: "2027-06-15" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("refuses reversed dates in one PATCH and accepts a valid rename", async () => {
    const s = await seed();
    const bad = await s.agent
      .patch(`/api/v1/academic-years/${s.year._id.toString()}`)
      .set("x-csrf-token", s.csrf)
      .send({ startDate: "2027-06-01", endDate: "2026-06-01" });
    expect(bad.status).toBe(400);
    const ok = await s.agent
      .patch(`/api/v1/academic-years/${s.year._id.toString()}`)
      .set("x-csrf-token", s.csrf)
      .send({ name: "2026/27" });
    expect(ok.status).toBe(200);
  });
});
