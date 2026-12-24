// Default role bundles give every role the reads its pages need, and the boot
// sync pushes newly granted keys onto schools that already exist.

import { describe, it, expect } from "vitest";
import request from "supertest";
import {
  Permission,
  Role,
  RolePermission,
  Staff,
  StaffAttendance,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeMember } from "../../../test/factories.js";
import { syncExistingTenantRoles } from "../seed.js";

bootIntegrationSuite();

async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  return agent;
}

describe("role bundles", () => {
  it("lets the accountant read the school structure the Fees page needs", async () => {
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
    for (const path of [
      "/academic-years",
      "/classes",
      "/sections",
      "/subjects",
    ]) {
      const res = await agent.get(`/api/v1${path}`);
      expect(res.status, path).toBe(200);
    }
    // Still no academic edits.
    const create = await agent.post("/api/v1/academic-years").send({});
    expect(create.status).toBe(403);
  });

  it("lets a teacher list academic years (Classes / Exams pages)", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const t = await makeMember({
      schoolId: a.school._id,
      role: "teacher",
      email: "t@alpha.test",
    });
    const agent = await login(t.user.email, t.password);
    expect((await agent.get("/api/v1/academic-years")).status).toBe(200);
  });

  it("shows an accountant linked to a staff record their own attendance", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const acc = await makeMember({
      schoolId: a.school._id,
      role: "accountant",
      email: "acc@alpha.test",
    });
    const staff = await Staff.create({
      schoolId: a.school._id,
      userId: acc.user._id,
      employeeId: "ST-1",
      firstName: "Ibrahim",
      lastName: "Ahmed",
    });
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    await StaffAttendance.create({
      schoolId: a.school._id,
      staffId: staff._id,
      date: today,
      status: "present",
      markedById: a.admin._id,
    });
    const agent = await login(acc.user.email, acc.password);
    const res = await agent.get("/api/v1/me/staff-attendance");
    expect(res.status).toBe(200);
    expect(res.body.data.linked).toBe(true);
    expect(res.body.data.records).toHaveLength(1);
  });

  it.each(["principal", "vice_principal"] as const)(
    "lets a %s open their own staff attendance",
    async (role) => {
      const a = await makeActiveSchool({
        name: "Alpha",
        adminEmail: "admin@alpha.test",
      });
      const m = await makeMember({
        schoolId: a.school._id,
        role,
        email: `${role}@alpha.test`,
      });
      const agent = await login(m.user.email, m.password);
      const res = await agent.get("/api/v1/me/staff-attendance");
      expect(res.status).toBe(200);
      expect(res.body.data.linked).toBe(false);
    }
  );
});

describe("boot sync of tenant roles", () => {
  it("adds newly granted permissions to schools that already exist", async () => {
    const a = await makeActiveSchool({
      name: "Alpha",
      adminEmail: "admin@alpha.test",
    });
    const role = await Role.findOne({
      key: "accountant",
      schoolId: a.school._id,
    });
    const perm = await Permission.findOne({ key: "academic_year:read" });
    // An existing school from before the grant: the link is missing.
    await RolePermission.deleteOne({
      roleId: role!._id,
      permissionId: perm!._id,
    });

    await syncExistingTenantRoles();

    expect(
      await RolePermission.countDocuments({
        roleId: role!._id,
        permissionId: perm!._id,
      })
    ).toBe(1);
  });
});
