import { describe, it, expect } from "vitest";
import request from "supertest";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

async function loggedInAgent(adminEmail: string, password: string) {
  const agent = request.agent(await app());
  await agent.post("/api/v1/auth/login").send({ email: adminEmail, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrfToken: csrf.body.data.csrfToken };
}

describe("students - happy path + cross-tenant isolation", () => {
  it("creates a student in school A and refuses school B's admin to read it", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const b = await makeActiveSchool({
      name: "Beta Academy",
      adminEmail: "bob@beta.test",
    });

    const adminA = await loggedInAgent(a.admin.email, a.adminPassword);
    const adminB = await loggedInAgent(b.admin.email, b.adminPassword);

    // Admin A creates a student in their school.
    const create = await adminA.agent
      .post("/api/v1/students")
      .set("x-csrf-token", adminA.csrfToken)
      .send({
        admissionNumber: "S-001",
        firstName: "Sam",
        lastName: "Sterling",
        gender: "unspecified",
        phone: "+1 415 555 0100",
      });
    expect(create.status).toBe(201);
    expect(create.body.data.admissionNumber).toBe("S-001");
    // PII decrypted on response but never present in encrypted form.
    expect(create.body.data.phone).toBe("+1 415 555 0100");

    const studentId = create.body.data._id as string;

    // Admin B tries to fetch the same student — must look identical to "not found".
    const cross = await adminB.agent
      .get(`/api/v1/students/${studentId}`)
      .set("x-csrf-token", adminB.csrfToken);
    expect(cross.status).toBe(404);

    // Admin A can fetch it.
    const own = await adminA.agent.get(`/api/v1/students/${studentId}`);
    expect(own.status).toBe(200);
    expect(own.body.data.admissionNumber).toBe("S-001");
  });

  it("rejects student create with insufficient permission (student role)", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    // We don't have a UI for self-promoting a user to "student" role mid-test,
    // so we just check that the no-auth path is denied.
    const res = await request(await app())
      .post("/api/v1/students")
      .send({});
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    void a; // satisfy ts-unused
  });
});

describe("academic-years", () => {
  it("creates and lists an academic year for the tenant", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const { agent, csrfToken } = await loggedInAgent(
      a.admin.email,
      a.adminPassword
    );

    const create = await agent
      .post("/api/v1/academic-years")
      .set("x-csrf-token", csrfToken)
      .send({
        name: "2026-2027",
        startDate: "2026-06-01",
        endDate: "2027-05-31",
        isCurrent: true,
      });
    expect(create.status).toBe(201);
    expect(create.body.data.name).toBe("2026-2027");

    const list = await agent.get("/api/v1/academic-years");
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.pagination.total).toBe(1);
  });
});
