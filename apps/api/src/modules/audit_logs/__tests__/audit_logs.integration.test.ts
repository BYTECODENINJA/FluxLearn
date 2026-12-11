// Audit-log date filter + validated query values reaching the handlers.

import { describe, it, expect } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import { AuditLog, Notification, School } from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import {
  makeActiveSchool,
  makeMember,
  makeSuperAdmin,
} from "../../../test/factories.js";
import { auditLogger } from "../../../services/audit.service.js";

bootIntegrationSuite();

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  await agent.post("/api/v1/auth/login").send({ email, password });
  return agent;
}

describe("audit log date filter", () => {
  it("includes the whole 'to' day (tenant and platform)", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    await AuditLog.create({
      schoolId: a.school._id,
      actorId: a.admin._id,
      actorRoleAtTime: "school_admin",
      action: "student.create",
      resource: "student",
      createdAt: new Date("2026-11-07T15:30:00Z"),
    });
    await AuditLog.create({
      schoolId: a.school._id,
      actorId: a.admin._id,
      actorRoleAtTime: "school_admin",
      action: "student.update",
      resource: "student",
      createdAt: new Date("2026-11-08T00:00:00Z"),
    });

    const admin = await login(a.admin.email, a.adminPassword);
    const tenant = await admin.get(
      "/api/v1/audit-logs?from=2026-11-07&to=2026-11-07&action=student.create"
    );
    expect(tenant.status).toBe(200);
    expect(tenant.body.data).toHaveLength(1);
    const nextDay = await admin.get(
      "/api/v1/audit-logs?to=2026-11-07&action=student.update"
    );
    expect(nextDay.body.data).toHaveLength(0);

    const { user, password } = await makeSuperAdmin();
    const sa = await login(user.email, password);
    const platform = await sa.get(
      "/api/v1/platform/audit-logs?from=2026-11-07&to=2026-11-07&action=student.create"
    );
    expect(platform.status).toBe(200);
    expect(platform.body.data).toHaveLength(1);
  });
});

describe("validated query values reach the handler", () => {
  it("applies defaults when page / pageSize are omitted", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const admin = await login(a.admin.email, a.adminPassword);
    const res = await admin.get("/api/v1/audit-logs");
    expect(res.status).toBe(200);
    expect(res.body.meta.pagination).toMatchObject({ page: 1, pageSize: 20 });
    expect(typeof res.body.meta.pagination.totalPages).toBe("number");
  });

  it("coerces numbers and reads unreadOnly=false as false", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const t = await makeMember({
      schoolId: a.school._id,
      role: "teacher",
      email: "t@alpha.test",
    });
    await Notification.create([
      {
        schoolId: a.school._id,
        userId: t.user._id,
        type: "system",
        title: "Read",
        body: "",
        readAt: new Date(),
      },
      {
        schoolId: a.school._id,
        userId: t.user._id,
        type: "system",
        title: "Unread",
        body: "",
      },
    ]);
    const agent = await login(t.user.email, t.password);

    const all = await agent.get(
      "/api/v1/notifications?unreadOnly=false&page=1&pageSize=5"
    );
    expect(all.status).toBe(200);
    expect(all.body.data.items).toHaveLength(2);
    expect(all.body.meta.pagination.pageSize).toBe(5);

    const unread = await agent.get("/api/v1/notifications?unreadOnly=true");
    expect(unread.body.data.items).toHaveLength(1);
    expect(unread.body.data.items[0].title).toBe("Unread");

    const bad = await agent.get("/api/v1/notifications?unreadOnly=maybe");
    expect(bad.status).toBe(400);
  });
});

describe("audit log action filter", () => {
  it("matches the start of the action name (tenant and platform)", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const row = (action: string) => ({
      schoolId: a.school._id,
      actorId: a.admin._id,
      actorRoleAtTime: "school_admin",
      action,
      resource: action.split(".")[0]!,
    });
    await AuditLog.create([
      row("school.signup"),
      row("school.approve"),
      row("student.create"),
      row("schoolyard.x"),
    ]);

    const admin = await login(a.admin.email, a.adminPassword);
    const prefix = await admin.get("/api/v1/audit-logs?action=school.");
    expect(prefix.status).toBe(200);
    expect(
      prefix.body.data.map((r: { action: string }) => r.action).sort()
    ).toEqual(["school.approve", "school.signup"]);
    const exact = await admin.get("/api/v1/audit-logs?action=student.create");
    expect(exact.body.data).toHaveLength(1);
    // Regex characters are literal: "." is not "any character", "(" doesn't 500.
    const literal = await admin.get(
      `/api/v1/audit-logs?action=${encodeURIComponent("school(")}`
    );
    expect(literal.status).toBe(200);
    expect(literal.body.data).toHaveLength(0);

    const { user, password } = await makeSuperAdmin();
    const sa = await login(user.email, password);
    const platform = await sa.get("/api/v1/platform/audit-logs?action=school.");
    expect(platform.status).toBe(200);
    expect(platform.body.data).toHaveLength(2);
  });
});

describe("audit snapshots", () => {
  it("stores ObjectIds and dates as strings, not their internal fields", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const school = await School.findById(a.school._id);
    const ownerId = new Types.ObjectId();
    await auditLogger.log({
      schoolId: a.school._id,
      actorId: a.admin._id,
      actorRoleAtTime: "super_admin",
      action: "school.approve",
      resource: "school",
      resourceId: a.school._id,
      before: school!.toObject(),
      after: {
        ownerUserId: ownerId,
        ids: [ownerId],
        approvedAt: new Date("2026-11-07T10:00:00Z"),
      },
    });
    const admin = await login(a.admin.email, a.adminPassword);
    const res = await admin.get("/api/v1/audit-logs?action=school.approve");
    const [entry] = res.body.data as {
      before: Record<string, unknown>;
      after: Record<string, unknown>;
    }[];
    expect(entry!.after).toEqual({
      ownerUserId: ownerId.toHexString(),
      ids: [ownerId.toHexString()],
      approvedAt: "2026-11-07T10:00:00.000Z",
    });
    expect(entry!.before._id).toBe(a.school._id.toHexString());
    expect(entry!.before.ownerUserId).toBe(a.admin._id.toHexString());
    expect(typeof entry!.before.approvedAt).toBe("string");
  });
});
