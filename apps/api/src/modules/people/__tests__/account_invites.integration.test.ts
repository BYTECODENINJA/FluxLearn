// Set-password invites for sign-ins an admin creates (teacher, staff member,
// parent, platform admin): the right email goes out, and an email outage
// never turns a saved record into a 500 (a retry would then say "already
// exists").

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import {
  AuditLog,
  Parent,
  SingleUseToken,
  Staff,
  Teacher,
  User,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeSuperAdmin } from "../../../test/factories.js";
import type * as EmailModule from "../../../services/email/index.js";

vi.mock("../../../services/email/index.js", async (importOriginal) => {
  const actual = await importOriginal<typeof EmailModule>();
  return { ...actual, sendEmail: vi.fn() };
});

import { sendEmail } from "../../../services/email/index.js";

bootIntegrationSuite();

beforeEach(() => {
  vi.mocked(sendEmail).mockReset();
  vi.mocked(sendEmail).mockResolvedValue({ id: "test" });
});

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = (await agent.get("/api/v1/auth/csrf")).body.data
    .csrfToken as string;
  return { agent, csrf };
}

async function adminOfAlpha() {
  const a = await makeActiveSchool({
    name: "Alpha Academy",
    adminEmail: "admin@alpha.test",
  });
  return { a, ...(await login(a.admin.email, a.adminPassword)) };
}

function sentTo(address: string) {
  return vi
    .mocked(sendEmail)
    .mock.calls.map(([msg]) => msg)
    .filter((msg) => msg.to === address);
}

const teacherBody = {
  employeeId: "T-001",
  firstName: "Omar",
  lastName: "Farouk",
  email: "omar@alpha.test",
};

describe("teacher invite", () => {
  it("emails a set-password invite (not the verify-email template) with the invite lifetime", async () => {
    const { agent, csrf } = await adminOfAlpha();
    const res = await agent
      .post("/api/v1/teachers")
      .set("x-csrf-token", csrf)
      .send(teacherBody);
    expect(res.status).toBe(201);

    const [msg] = sentTo("omar@alpha.test");
    expect(msg).toBeDefined();
    expect(msg!.subject).toBe("Set your fluxlearn password for Alpha Academy");
    expect(msg!.html).toContain("Set password");
    expect(msg!.html).not.toContain("Verify email");
    expect(msg!.text).toContain("as a teacher");
    // PASSWORD_RESET_TTL_MIN defaults to 60 -> a 24-hour invite.
    expect(msg!.text).toContain("expires in 24 hours");
    expect(msg!.text).toContain("/reset-password?token=");

    const user = await User.findOne({ email: "omar@alpha.test" });
    const token = await SingleUseToken.findOne({
      userId: user!._id,
      purpose: "password_reset",
    });
    const hours = (token!.expiresAt.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
  });

  it("saves the teacher and answers 201 when the email can't be delivered", async () => {
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const { agent, csrf } = await adminOfAlpha();
    const res = await agent
      .post("/api/v1/teachers")
      .set("x-csrf-token", csrf)
      .send(teacherBody);
    expect(res.status).toBe(201);
    expect(await Teacher.countDocuments({ employeeId: "T-001" })).toBe(1);
    const audit = await AuditLog.findOne({ action: "teacher.create" });
    expect(audit?.metadata).toMatchObject({ inviteEmail: "failed" });

    // The account exists, so "Forgot password" still works for them.
    vi.mocked(sendEmail).mockReset();
    vi.mocked(sendEmail).mockResolvedValue({ id: "test" });
    const forgot = await request((await startTestEnv()).app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "omar@alpha.test" });
    expect(forgot.status).toBe(202);
    expect(sentTo("omar@alpha.test").map((m) => m.subject)).toEqual([
      "Reset your fluxlearn password",
    ]);
  });
});

describe("staff and parent invites", () => {
  it("emails a new staff sign-in a set-password invite", async () => {
    const { agent, csrf } = await adminOfAlpha();
    const res = await agent
      .post("/api/v1/staff")
      .set("x-csrf-token", csrf)
      .send({
        employeeId: "S-001",
        firstName: "Priya",
        lastName: "Das",
        email: "priya@alpha.test",
      });
    expect(res.status).toBe(201);
    const [msg] = sentTo("priya@alpha.test");
    expect(msg?.text).toContain("as a staff member");
    expect(msg?.html).toContain("Set password");
  });

  it("sends nothing for a staff member without a sign-in", async () => {
    const { agent, csrf } = await adminOfAlpha();
    const res = await agent
      .post("/api/v1/staff")
      .set("x-csrf-token", csrf)
      .send({ employeeId: "S-002", firstName: "Ethan", lastName: "Brooks" });
    expect(res.status).toBe(201);
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled();
  });

  it("emails a new parent sign-in, but not an existing account", async () => {
    const { agent, csrf } = await adminOfAlpha();
    const res = await agent
      .post("/api/v1/parents")
      .set("x-csrf-token", csrf)
      .send({
        firstName: "Sara",
        lastName: "Khan",
        email: "sara@family.test",
        relation: "mother",
      });
    expect(res.status).toBe(201);
    expect(sentTo("sara@family.test")[0]?.text).toContain("as a parent");

    vi.mocked(sendEmail).mockClear();

    const linked = await agent
      .post("/api/v1/parents")
      .set("x-csrf-token", csrf)
      .send({
        firstName: "School",
        lastName: "Admin",
        email: "admin@alpha.test",
        relation: "father",
      });
    expect(linked.status).toBe(201);
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled();
  });

  it("saves staff and parents when the email can't be delivered", async () => {
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const { agent, csrf } = await adminOfAlpha();
    const staff = await agent
      .post("/api/v1/staff")
      .set("x-csrf-token", csrf)
      .send({
        employeeId: "S-003",
        firstName: "Lena",
        lastName: "Ray",
        email: "lena@alpha.test",
      });
    expect(staff.status).toBe(201);
    expect(await Staff.countDocuments({ employeeId: "S-003" })).toBe(1);
    const parent = await agent
      .post("/api/v1/parents")
      .set("x-csrf-token", csrf)
      .send({
        firstName: "Ravi",
        lastName: "Shah",
        email: "ravi@family.test",
      });
    expect(parent.status).toBe(201);
    expect(await Parent.countDocuments({ firstName: "Ravi" })).toBe(1);
    expect(await AuditLog.findOne({ action: "parent.create" })).toMatchObject({
      metadata: { inviteEmail: "failed" },
    });
  });
});

describe("platform admin invite", () => {
  it("creates the invite and answers 201 when the email can't be delivered", async () => {
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const { user, password } = await makeSuperAdmin();
    const { agent, csrf } = await login(user.email, password);
    const res = await agent
      .post("/api/v1/platform/users/invite")
      .set("x-csrf-token", csrf)
      .send({
        email: "ops@fluxlearn.test",
        firstName: "Ops",
        lastName: "Person",
      });
    expect(res.status).toBe(201);
    expect(await User.countDocuments({ email: "ops@fluxlearn.test" })).toBe(1);
    const call = vi.mocked(sendEmail).mock.calls[0]?.[0];
    expect(call?.subject).toBe("Set your fluxlearn password");
    expect(call?.text).toContain("as a platform super admin");
  });
});
