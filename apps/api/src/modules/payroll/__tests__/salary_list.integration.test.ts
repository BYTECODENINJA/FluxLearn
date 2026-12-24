// GET /salary-records names whose payslip each row is: name + employee ID of
// this school's teacher or staff member, and nothing more (no PII).

import { describe, it, expect } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import { SalaryRecord, Staff, Teacher } from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";

bootIntegrationSuite();

async function schoolWithPayroll(name: string, email: string, prefix: string) {
  const a = await makeActiveSchool({ name, adminEmail: email });
  const by = {
    schoolId: a.school._id,
    createdBy: a.admin._id,
    updatedBy: a.admin._id,
  };
  const teacher = await Teacher.create({
    ...by,
    userId: new Types.ObjectId(),
    employeeId: `${prefix}-T1`,
    firstName: "Omar",
    lastName: "Farouk",
  });
  const staff = await Staff.create({
    ...by,
    employeeId: `${prefix}-S1`,
    firstName: "Priya",
    lastName: "Das",
  });
  const slip = (
    person: { teacherId: Types.ObjectId } | { staffId: Types.ObjectId },
    n: number
  ) =>
    SalaryRecord.create({
      schoolId: a.school._id,
      ...person,
      year: 2026,
      month: 11,
      baseAmount: 1000,
      netAmount: 1000,
      payslipNumber: `${prefix}-PS-${n}`,
    });
  await slip({ teacherId: teacher._id }, 1);
  await slip({ staffId: staff._id }, 2);
  const agent = request.agent((await startTestEnv()).app);
  await agent
    .post("/api/v1/auth/login")
    .send({ email: a.admin.email, password: a.adminPassword });
  return { a, agent, teacher, staff };
}

describe("GET /salary-records", () => {
  it("includes each row's employee name and ID", async () => {
    const s = await schoolWithPayroll("Alpha", "admin@alpha.test", "A");
    const res = await s.agent.get("/api/v1/salary-records");
    expect(res.status).toBe(200);
    const byNumber = new Map(
      (res.body.data as { payslipNumber: string; employee: unknown }[]).map(
        (r) => [r.payslipNumber, r.employee]
      )
    );
    expect(byNumber.get("A-PS-1")).toEqual({
      name: "Omar Farouk",
      employeeId: "A-T1",
    });
    expect(byNumber.get("A-PS-2")).toEqual({
      name: "Priya Das",
      employeeId: "A-S1",
    });
  });

  it("still names a removed employee's payslip", async () => {
    const s = await schoolWithPayroll("Alpha", "admin@alpha.test", "A");
    await Teacher.updateOne(
      { _id: s.teacher._id },
      { $set: { deletedAt: new Date() } }
    );
    const res = await s.agent.get("/api/v1/salary-records");
    const row = (
      res.body.data as { payslipNumber: string; employee: unknown }[]
    ).find((r) => r.payslipNumber === "A-PS-1");
    expect(row?.employee).toEqual({ name: "Omar Farouk", employeeId: "A-T1" });
  });

  it("never names another school's employee", async () => {
    const alpha = await schoolWithPayroll("Alpha", "admin@alpha.test", "A");
    const beta = await schoolWithPayroll("Beta", "admin@beta.test", "B");
    // A forged row in Alpha pointing at Beta's teacher.
    await SalaryRecord.create({
      schoolId: alpha.a.school._id,
      teacherId: beta.teacher._id,
      year: 2026,
      month: 10,
      baseAmount: 1,
      netAmount: 1,
      payslipNumber: "A-PS-X",
    });
    const res = await alpha.agent.get("/api/v1/salary-records");
    const rows = res.body.data as {
      payslipNumber: string;
      employee: unknown;
    }[];
    expect(rows.map((r) => r.payslipNumber)).not.toContain("B-PS-1");
    expect(rows.find((r) => r.payslipNumber === "A-PS-X")?.employee).toBeNull();
  });
});
