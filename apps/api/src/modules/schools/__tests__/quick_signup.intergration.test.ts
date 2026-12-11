// Integration tests for POST /schools/quick-signup - the post-OAuth quick
// onboarding flow for an already-authenticated user..

import { describe, it, expect } from "vitest";
import request from "supertest";
import type { Application } from "express";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { School, User, UserRole, Role } from "@fluxlearn/db";
import { hashPassword } from "../../../utils/argon.js";
import { ensureBaseSeed } from "../../../test/factories.js";

bootIntegrationSuite();

async function app(): Promise<Application> {
  return (await startTestEnv()).app;
}

// Seed a platform user directly (no /auth/register call - that uses the same
// rate-limit bucket as /auth/login and pollutes downstream tests).
async function makePlatformUser(email: string, password: string) {
  await ensureBaseSeed();
  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    firstName: "Test",
    lastName: "User",
    isActive: true,
    emailVerifiedAt: new Date(),
    authProviders: ["password"],
  });
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  await UserRole.create({
    userId: user._id,
    roleId: userRole!._id,
    schoolId: null,
  });
  return user;
}

async function loginAgent(a: Application, email: string, password: string) {
  const agent = request.agent(a);
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrfRes = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrfRes.body.data.csrfToken as string };
}

describe("POST /api/v1/schools/quick-signup", () => {
  it("requires authentication", async () => {
    const res = await request(await app())
      .post("/api/v1/schools/quick-signup")
      .send({
        institutionName: "Anon Academy",
        institutionType: "school",
        address: "1 Test St",
        contactEmail: "a@a.test",
        contactPhone: "+1 555 0100",
        expectedStudentCount: 100,
      });
    expect(res.status).toBe(401);
  });

  it("creates a pending school owned by the authenticated user", async () => {
    const a = await app();
    await makePlatformUser("owner@example.test", "Secret123!");
    const { agent, csrf } = await loginAgent(
      a,
      "owner@example.test",
      "Secret123!"
    );

    const res = await agent
      .post("/api/v1/schools/quick-signup")
      .set("x-csrf-token", csrf)
      .send({
        institutionName: "Olive Academy",
        institutionType: "school",
        address: "2 Test St",
        contactEmail: "contact@olive.test",
        contactPhone: "+1 555 0101",
        expectedStudentCount: 250,
      });

    expect(res.status).toBe(202);
    expect(res.body.success).toBe(true);
    expect(res.body.data.school.status).toBe("pending_approval");
    expect(res.body.data.school.name).toBe("Olive Academy");

    const created = await School.findOne({ name: "Olive Academy" });
    expect(created).not.toBeNull();
    expect(created?.ownerUserId?.toString()).toBe(res.body.data.owner.id);

    const mine = await agent.get("/api/v1/schools/mine");
    expect(mine.status).toBe(200);
    expect(mine.body.data).toMatchObject({
      name: "Olive Academy",
      status: "pending_approval",
    });
  });

  it("GET /schools/mine prefers a pending application over an older rejection", async () => {
    const a = await app();
    const user = await makePlatformUser("reapply@example.test", "Secret123!");
    await School.create({
      name: "Old School",
      type: "school",
      address: "9 Old St",
      contactEmail: "old@x.test",
      contactPhone: "+1 555 0199",
      expectedStudentCount: 10,
      status: "rejected",
      ownerUserId: user._id,
      createdBy: user._id,
      updatedBy: user._id,
      rejectedAt: new Date(),
      rejectedReason: "Incomplete",
    });
    const { agent, csrf } = await loginAgent(
      a,
      "reapply@example.test",
      "Secret123!"
    );
    const created = await agent
      .post("/api/v1/schools/quick-signup")
      .set("x-csrf-token", csrf)
      .send({
        institutionName: "New School",
        institutionType: "school",
        address: "4 New St",
        contactEmail: "new@x.test",
        contactPhone: "+1 555 0103",
        expectedStudentCount: 40,
      });
    expect(created.status).toBe(202);

    const mine = await agent.get("/api/v1/schools/mine");
    expect(mine.status).toBe(200);
    expect(mine.body.data.name).toBe("New School");
    expect(mine.body.data.status).toBe("pending_approval");
  });

  it("rejects a second school for the same owner with CONFLICT", async () => {
    const a = await app();
    await makePlatformUser("double@example.test", "Secret123!");
    const { agent, csrf } = await loginAgent(
      a,
      "double@example.test",
      "Secret123!"
    );
    const body = {
      institutionName: "First School",
      institutionType: "school" as const,
      address: "3 Test St",
      contactEmail: "first@x.test",
      contactPhone: "+1 555 0102",
      expectedStudentCount: 50,
    };
    const first = await agent
      .post("/api/v1/schools/quick-signup")
      .set("x-csrf-token", csrf)
      .send(body);
    expect(first.status).toBe(202);

    const second = await agent
      .post("/api/v1/schools/quick-signup")
      .set("x-csrf-token", csrf)
      .send({ ...body, institutionName: "Second School" });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("CONFLICT");
  });
});
