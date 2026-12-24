import { describe, it, expect } from "vitest";
import request from "supertest";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeSuperAdmin } from "../../../test/factories.js";
import { Notification, School, User, UserRole, Role } from "@fluxlearn/db";
import { hashPassword } from "../../../utils/argon.js";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

describe("notifications - created on school approval", () => {
  it("super admin gets a notification when a school signs up", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin(
      "super@fluxlearn.test"
    );

    // School signup is public.
    const signup = await request(await app())
      .post("/api/v1/schools/signup")
      .send({
        institutionName: "Notify Academy",
        institutionType: "school",
        address: "123 Notify Rd",
        contactEmail: "hi@notify.test",
        contactPhone: "+1 555 0100",
        expectedStudentCount: 100,
        admin: {
          firstName: "N",
          lastName: "A",
          email: "admin@notify.test",
          password: "Secret123!",
        },
      });
    expect(signup.status).toBe(202);

    // The super admin should now have one notification.
    const agent = request.agent(await app());
    await agent
      .post("/api/v1/auth/login")
      .send({ email: superAdmin.email, password: superPw });
    const list = await agent.get("/api/v1/notifications");
    expect(list.status).toBe(200);
    expect(list.body.data.unread).toBeGreaterThanOrEqual(1);
    const items = list.body.data.items as Array<{
      type: string;
      title: string;
    }>;
    expect(items.some((i) => i.type === "school.signup")).toBe(true);
  });

  it("mark-all-read clears unread count", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    // Insert two notifications directly.
    await Notification.create({
      schoolId: a.school._id,
      userId: a.admin._id,
      type: "system",
      title: "Test 1",
      body: "",
      link: null,
    });
    await Notification.create({
      schoolId: a.school._id,
      userId: a.admin._id,
      type: "system",
      title: "Test 2",
      body: "",
      link: null,
    });

    const agent = request.agent(await app());
    await agent
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: a.adminPassword });
    const csrf = await agent.get("/api/v1/auth/csrf");

    const before = await agent.get("/api/v1/notifications/unread-count");
    expect(before.body.data.unread).toBe(2);

    const mark = await agent
      .post("/api/v1/notifications/mark-all-read")
      .set("x-csrf-token", csrf.body.data.csrfToken)
      .send({});
    expect(mark.status).toBe(200);
    expect(mark.body.data.modified).toBe(2);

    const after = await agent.get("/api/v1/notifications/unread-count");
    expect(after.body.data.unread).toBe(0);
    // Silence the lint about unused imports in this test file.
    void School;
    void User;
    void UserRole;
    void Role;
    void hashPassword;
  });
});
