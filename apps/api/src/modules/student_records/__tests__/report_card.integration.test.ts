// The report card's attendance line counts the year so far, like the
// attendance tab: approved leave writes "excused" days ahead of time, and a
// day that hasn't happened yet must not lower (or pad) the rate.

import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import type { ReactElement } from "react";
import {
  AcademicYear,
  AttendanceRecord,
  Class,
  Exam,
  Section,
  Student,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";
import type { ReportCardData } from "../../../services/pdf/report_card.js";

const rendered: ReportCardData[] = [];
vi.mock("../../../services/pdf/render.js", () => ({
  renderPdfToBuffer: async (
    element: ReactElement<{ data: ReportCardData }>
  ) => {
    rendered.push(element.props.data);
    return Buffer.from("%PDF-1.4 test");
  },
}));

bootIntegrationSuite();

const DAY = 86_400_000;
const today = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

describe("report card attendance", () => {
  it("counts only days up to today, not approved leave still to come", async () => {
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
      name: "Current",
      startDate: new Date(today().getTime() - 60 * DAY),
      endDate: new Date(today().getTime() + 200 * DAY),
      isCurrent: true,
    });
    const cls = await Class.create({
      ...by,
      academicYearId: year._id,
      name: "Grade 1",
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
      firstName: "Aisha",
      lastName: "Khan",
    });
    const exam = await Exam.create({
      ...by,
      academicYearId: year._id,
      name: "Term 1",
      startDate: today(),
      endDate: today(),
      maxMarks: 100,
    });
    const mark = (offsetDays: number, status: "present" | "excused") =>
      AttendanceRecord.create({
        schoolId: a.school._id,
        date: new Date(today().getTime() + offsetDays * DAY),
        sectionId: section._id,
        classId: cls._id,
        academicYearId: year._id,
        studentId: student._id,
        status,
      });

    await mark(-1, "present");
    await mark(0, "present");
    // Leave approved for the next two days is already on the register.
    await mark(1, "excused");
    await mark(2, "excused");

    const agent = request.agent((await startTestEnv()).app);
    await agent
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: a.adminPassword });
    const res = await agent.get(
      `/api/v1/student-records/${student._id.toString()}/report-card.pdf?examId=${exam._id.toString()}`
    );
    expect(res.status).toBe(200);
    expect(rendered.at(-1)?.attendance).toEqual({
      present: 2,
      total: 2,
      rate: 100,
    });

    // The attendance tab agrees.
    const tab = await agent.get(
      `/api/v1/student-records/${student._id.toString()}/attendance`
    );
    expect(tab.body.data.summary).toMatchObject({ total: 2, rate: 100 });
  });
});
