// POST /salary-records/:id/pay refuses a cancelled payslip.

import { describe, it, expect } from "vitest";
import request from "supertest";
import { SalaryRecord } from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";

bootIntegrationSuite();

async function seed(status: "pending" | "cancelled") {
  const a = await makeActiveSchool({
    name: "Alpha",
    adminEmail: "admin@alpha.test",
  });
  const record = await SalaryRecord.create({
    schoolId: a.school._id,
    year: 2026,
    month: 11,
    baseAmount: 1000,
    netAmount: 1000,
    payslipNumber: "PS-2026-11-0001",
    status,
  });
  const agent = request.agent((await startTestEnv()).app);
  await agent
    .post("/api/v1/auth/login")
    .send({ email: a.admin.email, password: a.adminPassword });
  const csrf = (await agent.get("/api/v1/auth/csrf")).body.data
    .csrfToken as string;
  return { record, agent, csrf };
}

describe("POST /salary-records/:id/pay", () => {
  it("refuses a cancelled payslip with CONFLICT", async () => {
    const s = await seed("cancelled");
    const res = await s.agent
      .post(`/api/v1/salary-records/${s.record._id.toString()}/pay`)
      .set("x-csrf-token", s.csrf)
      .send({ method: "cash" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
    expect((await SalaryRecord.findById(s.record._id))!.status).toBe(
      "cancelled"
    );
  });

  it("still pays a pending payslip", async () => {
    const s = await seed("pending");
    const res = await s.agent
      .post(`/api/v1/salary-records/${s.record._id.toString()}/pay`)
      .set("x-csrf-token", s.csrf)
      .send({ method: "cash" });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("paid");
  });
});
