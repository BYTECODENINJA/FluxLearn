// CSV exports need report:export AND the read permission for the data.

import { describe, it, expect } from "vitest";
import request from "supertest";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeMember } from "../../../test/factories.js";

bootIntegrationSuite();

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  await agent.post("/api/v1/auth/login").send({ email, password });
  return agent;
}

const FEES = "/api/v1/reports/fees/export.csv";
const PAYROLL = "/api/v1/reports/payroll/export.csv?year=2026";
const ATTENDANCE =
  "/api/v1/reports/attendance/export.csv?from=2026-11-01&to=2026-11-07";

describe("report exports", () => {
  it("keeps the principal out of fee and payroll exports", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const p = await makeMember({
      schoolId: a.school._id,
      role: "principal",
      email: "p@alpha.test",
    });
    const agent = await login(p.user.email, p.password);
    for (const path of [FEES, PAYROLL]) {
      const res = await agent.get(path);
      expect(res.status, path).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    }
    expect((await agent.get(ATTENDANCE)).status).toBe(200);
  });

  it("keeps the accountant out of the attendance export", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const acc = await makeMember({
      schoolId: a.school._id,
      role: "accountant",
      email: "acc@alpha.test",
    });
    const agent = await login(acc.user.email, acc.password);
    expect((await agent.get(ATTENDANCE)).status).toBe(403);
    expect((await agent.get(FEES)).status).toBe(200);
    expect((await agent.get(PAYROLL)).status).toBe(200);
  });

  it("lets the school admin export everything", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const agent = await login(a.admin.email, a.adminPassword);
    for (const path of [FEES, PAYROLL, ATTENDANCE]) {
      const res = await agent.get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers["content-type"]).toMatch(/text\/csv/u);
    }
  });
});
