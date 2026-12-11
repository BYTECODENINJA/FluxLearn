// School lifecycle emails: the rejection email reaches the (soon soft-deleted)
// owner, and a failing email provider never turns a saved change into a 500.

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { AuditLog, Notification, School, User } from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeSuperAdmin } from "../../../test/factories.js";
import type * as EmailModule from "../../../services/email/index.js";

vi.mock("../../../services/email/index.js", async (importOriginal) => {
  const actual = await importOriginal<typeof EmailModule>();
  return { ...actual, sendEmail: vi.fn() };
});

import { sendEmail } from "../../../services/email/index.js";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

beforeEach(() => {
  vi.mocked(sendEmail).mockReset();
  vi.mocked(sendEmail).mockResolvedValue({ id: "test" });
});

const signupBody = {
  institutionName: "Gamma School",
  institutionType: "school",
  address: "1 Gamma Road",
  contactEmail: "info@gamma.test",
  contactPhone: "+1 555 0300",
  expectedStudentCount: 120,
  admin: {
    firstName: "Gia",
    lastName: "Owner",
    email: "gia@gamma.test",
    password: "Secret123!",
  },
};

async function superAgent() {
  const { user, password } = await makeSuperAdmin();
  const agent = request.agent(await app());
  await agent.post("/api/v1/auth/login").send({ email: user.email, password });
  const csrf = (await agent.get("/api/v1/auth/csrf")).body.data
    .csrfToken as string;
  return { agent, csrf };
}

describe("school lifecycle emails", () => {
  it("sends the rejection email to the owner before their account is soft-deleted", async () => {
    const signup = await request(await app())
      .post("/api/v1/schools/signup")
      .send(signupBody);
    expect(signup.status).toBe(202);
    const school = await School.findOne({ contactEmail: "info@gamma.test" });
    vi.mocked(sendEmail).mockClear();

    const sa = await superAgent();
    const res = await sa.agent
      .post(`/api/v1/platform/schools/${school!._id.toString()}/reject`)
      .set("x-csrf-token", sa.csrf)
      .send({ reason: "Incomplete documents" });
    expect(res.status).toBe(200);

    const recipients = vi.mocked(sendEmail).mock.calls.map(([msg]) => msg.to);
    expect(recipients).toContain("gia@gamma.test");
    const owner = await User.findOne({
      email: "gia@gamma.test",
      _includeDeleted: true,
    });
    expect(owner?.deletedAt).not.toBeNull();
  });

  it("keeps signup working when the email provider is down", async () => {
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const signup = await request(await app())
      .post("/api/v1/schools/signup")
      .send(signupBody);
    expect(signup.status).toBe(202);
    expect(await AuditLog.countDocuments({ action: "school.signup" })).toBe(1);
  });

  it("approves, notifies and audits even when the approval email fails", async () => {
    await request(await app())
      .post("/api/v1/schools/signup")
      .send(signupBody);
    const school = await School.findOne({ contactEmail: "info@gamma.test" });
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));

    const sa = await superAgent();
    const res = await sa.agent
      .post(`/api/v1/platform/schools/${school!._id.toString()}/approve`)
      .set("x-csrf-token", sa.csrf)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("active");
    expect(await Notification.countDocuments({ type: "school.approved" })).toBe(
      1
    );
    expect(await AuditLog.countDocuments({ action: "school.approve" })).toBe(1);
  });

  it("rejects cleanly when the rejection email fails", async () => {
    await request(await app())
      .post("/api/v1/schools/signup")
      .send(signupBody);
    const school = await School.findOne({ contactEmail: "info@gamma.test" });
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));

    const sa = await superAgent();
    const res = await sa.agent
      .post(`/api/v1/platform/schools/${school!._id.toString()}/reject`)
      .set("x-csrf-token", sa.csrf)
      .send({ reason: "Incomplete documents" });
    expect(res.status).toBe(200);
    expect(await AuditLog.countDocuments({ action: "school.reject" })).toBe(1);
  });
});
