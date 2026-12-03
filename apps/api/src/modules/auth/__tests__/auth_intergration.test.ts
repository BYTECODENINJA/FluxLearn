import { describe, it, expect } from "vitest";
import request from "supertest";
import type { Application } from "express";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeSuperAdmin } from "../../../test/factories.js";

bootIntegrationSuite();

async function app(): Promise<Application> {
  return (await startTestEnv()).app;
}

describe("POST /api/v1/auth/login", () => {
  it("logs a super admin in and sets cookies", async () => {
    await makeSuperAdmin("super@fluxlearn.test", "Secret123!");
    const res = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: "super@fluxlearn.test", password: "Secret123!" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.role).toBe("super_admin");
    const cookies = res.headers["set-cookie"];
    expect(
      Array.isArray(cookies) ? cookies.join(";") : String(cookies)
    ).toMatch(/fluxlearn_access=/u);
  });

  it("rejects bad credentials with UNAUTHENTICATED", async () => {
    await makeSuperAdmin("super@fluxlearn.test", "Secret123!");
    const res = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: "super@fluxlearn.test", password: "WRONG" });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("GET /api/v1/auth/me", () => {
  it("returns the current user after login", async () => {
    const { admin, adminPassword } = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const agent = request.agent(await app());
    await agent
      .post("/api/v1/auth/login")
      .send({ email: admin.email, password: adminPassword });
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe("alice@alpha.test");
    expect(me.body.data.role).toBe("school_admin");
    expect(Array.isArray(me.body.data.permissions)).toBe(true);
    expect(me.body.data.avatarUrl).toBeNull();

    const { User } = await import("@fluxlearn/db");
    await User.updateOne(
      { email: admin.email },
      { $set: { avatarUrl: "https://cdn.example" } }
    );
    const withPhoto = await agent.get("/api/v1/auth/me");
    expect(withPhoto.status).toBe(200);
    expect(withPhoto.body.data.avatarUrl).toBe("https://cdn.example");
  });
});

describe("POST /api/v1/auth/register", () => {
  it("creates a self-registered user and blocks password login until the email is verified", async () => {
    const a = await app();
    const reg = await request(a).post("/api/v1/auth/register").send({
      firstName: "Pat",
      lastName: "Doe",
      email: "pat@example.test",
      password: "Secret123!",
    });
    expect(reg.status).toBe(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.email).toBe("pat@example.test");

    const blocked = await request(a)
      .post("/api/v1/auth/login")
      .send({ email: "pat@example.test", password: "Secret123!" });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("EMAIL_NOT_VERIFIED");

    const { User } = await import("@fluxlearn/db");
    await User.updateOne(
      { email: "pat@example.test" },
      { $set: { emailVerifiedAt: new Date() } }
    );
    const login = await request(a)
      .post("/api/v1/auth/login")
      .send({ email: "pat@example.test", password: "Secret123!" });
    expect(login.status).toBe(200);
    expect(login.body.success).toBe(true);
    expect(login.body.data.role).toBe("user");
    expect(login.body.data.schoolId).toBeNull();
  });

  it("rejects duplicate emails with CONFLICT", async () => {
    const a = await app();
    const body = {
      firstName: "Pat",
      lastName: "Doe",
      email: "dupe@example.test",
      password: "Secret123!",
    };
    const first = await request(a).post("/api/v1/auth/register").send(body);
    expect(first.status).toBe(201);
    const dupe = await request(a).post("/api/v1/auth/register").send(body);
    expect(dupe.status).toBe(409);
    expect(dupe.body.error.code).toBe("CONFLICT");
  });

  it("rejects weak passwords with VALIDATION_ERROR", async () => {
    const res = await request(await app())
      .post("/api/v1/auth/register")
      .send({
        firstName: "Pat",
        lastName: "Doe",
        email: "weak@example.test",
        password: "weak",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
