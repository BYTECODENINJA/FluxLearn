import { describe, it, expect } from "vitest";
import request from "supertest";
import { type Types } from "mongoose";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";
import {
  AcademicYear,
  Class,
  Section,
  Student,
  Enrollment,
  FeeInvoice,
  AuditLog,
} from "@fluxlearn/db";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

async function loggedInAdmin(email: string, password: string) {
  const agent = request.agent(await app());
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken };
}

async function seedYearWithEnrolledStudent(
  schoolId: Types.ObjectId,
  adminId: Types.ObjectId
) {
  const year = await AcademicYear.create({
    schoolId,
    name: "2026-2027",
    startDate: new Date("2026-06-01"),
    endDate: new Date("2027-05-31"),
    isCurrent: true,
    createdBy: adminId,
    updatedBy: adminId,
  });
  const cls = await Class.create({
    schoolId,
    academicYearId: year._id,
    name: "Grade 9",
    subjectIds: [],
    createdBy: adminId,
    updatedBy: adminId,
  });
  const section = await Section.create({
    schoolId,
    classId: cls._id,
    name: "A",
    capacity: 40,
    createdBy: adminId,
    updatedBy: adminId,
  });
  const student = await Student.create({
    schoolId,
    admissionNumber: "S-200",
    firstName: "Pat",
    lastName: "Patel",
    gender: "unspecified",
    parentIds: [],
    createdBy: adminId,
    updatedBy: adminId,
  });
  await Enrollment.create({
    schoolId,
    studentId: student._id,
    academicYearId: year._id,
    sectionId: section._id,
    status: "active",
    enrolledAt: new Date(),
    createdBy: adminId,
    updatedBy: adminId,
  });
  return { year, section, student };
}

describe("fees - structure -> invoice -> payment", () => {
  it("creates a structure, generates invoices idempotently, and records a payment", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const seeded = await seedYearWithEnrolledStudent(a.school._id, a.admin._id);
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);

    // 1. Create a fee structure
    const struct = await agent
      .post("/api/v1/fee-structures")
      .set("x-csrf-token", csrf)
      .send({
        academicYearId: seeded.year._id.toString(),
        name: "Tuition - Term 1",
        frequency: "one_time",
        items: [
          { name: "Tuition", amount: 500 },
          { name: "Activity fee", amount: 50 },
        ],
      });
    expect(struct.status).toBe(201);
    expect(struct.body.data.totalAmount).toBe(550);

    // 2. Generate invoices (idempotent on second call)
    const generate = await agent
      .post("/api/v1/fee-invoices/generate")
      .set("x-csrf-token", csrf)
      .send({
        feeStructureId: struct.body.data._id,
        periodKey: "2026-Q1",
        sectionId: seeded.section._id.toString(),
        dueDate: "2026-07-01",
      });
    expect(generate.status).toBe(200);
    expect(generate.body.data.created).toBe(1);
    expect(generate.body.data.skipped).toBe(0);

    const generateAgain = await agent
      .post("/api/v1/fee-invoices/generate")
      .set("x-csrf-token", csrf)
      .send({
        feeStructureId: struct.body.data._id,
        periodKey: "2026-Q1",
        sectionId: seeded.section._id.toString(),
        dueDate: "2026-07-01",
      });
    expect(generateAgain.body.data.created).toBe(0);
    expect(generateAgain.body.data.skipped).toBe(1);

    // 3. Record a partial payment
    const invoice = await FeeInvoice.findOne({ studentId: seeded.student._id });
    expect(invoice).not.toBeNull();
    const partial = await agent
      .post("/api/v1/fee-payments")
      .set("x-csrf-token", csrf)
      .send({
        invoiceId: invoice!._id.toString(),
        amount: 200,
        method: "cash",
        reference: "",
      });
    expect(partial.status).toBe(201);
    expect(partial.body.data.invoice.status).toBe("partial");
    expect(partial.body.data.invoice.amountPaid).toBe(200);

    // 4. Pay the rest
    const full = await agent
      .post("/api/v1/fee-payments")
      .set("x-csrf-token", csrf)
      .send({
        invoiceId: invoice!._id.toString(),
        amount: 350,
        method: "bank_transfer",
        reference: "TX-001",
      });
    expect(full.status).toBe(201);
    expect(full.body.data.invoice.status).toBe("paid");

    // 5. Overpayment rejected
    const over = await agent
      .post("/api/v1/fee-payments")
      .set("x-csrf-token", csrf)
      .send({
        invoiceId: invoice!._id.toString(),
        amount: 10,
        method: "cash",
        reference: "",
      });
    expect(over.status).toBe(400);

    // 6. Audit captured collect events
    const audits = await AuditLog.find({
      action: "fee.collect",
      schoolId: a.school._id,
    });
    expect(audits.length).toBe(2);
  });
});

describe("fees - invoice list", () => {
  it("names the student on each invoice, filters by student, and stays in its school", async () => {
    const a = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const b = await makeActiveSchool({
      name: "Beta School",
      adminEmail: "bob@beta.test",
    });
    const seeded = await seedYearWithEnrolledStudent(a.school._id, a.admin._id);
    const other = await Student.create({
      schoolId: a.school._id,
      admissionNumber: "S-201",
      firstName: "Riley",
      lastName: "Rao",
      gender: "unspecified",
      parentIds: [],
      createdBy: a.admin._id,
      updatedBy: a.admin._id,
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const struct = await agent
      .post("/api/v1/fee-structures")
      .set("x-csrf-token", csrf)
      .send({
        academicYearId: seeded.year._id.toString(),
        name: "Tuition",
        frequency: "one_time",
        items: [{ name: "Tuition", amount: 100 }],
      });
    expect(struct.status).toBe(201);
    const generate = await agent
      .post("/api/v1/fee-invoices/generate")
      .set("x-csrf-token", csrf)
      .send({
        feeStructureId: struct.body.data._id,
        periodKey: "2026-Q1",
        studentIds: [seeded.student._id.toString(), other._id.toString()],
        dueDate: "2026-07-01",
      });
    expect(generate.body.data.created).toBe(2);

    const all = await agent.get("/api/v1/fee-invoices");
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    const names = (
      all.body.data as { student: { name: string; admissionNumber: string } }[]
    )
      .map((i) => `${i.student.name} ${i.student.admissionNumber}`)
      .sort();
    expect(names).toEqual(["Pat Patel S-200", "Riley Rao S-201"]);

    const mine = await agent
      .get("/api/v1/fee-invoices")
      .query({ studentId: other._id.toString(), status: "pending" });
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].student).toEqual({
      name: "Riley Rao",
      admissionNumber: "S-201",
    });

    // School B sees none of A's invoices, even when asking for A's student.
    const bAgent = await loggedInAdmin(b.admin.email, b.adminPassword);
    const cross = await bAgent.agent
      .get("/api/v1/fee-invoices")
      .query({ studentId: other._id.toString() });
    expect(cross.status).toBe(200);
    expect(cross.body.data).toHaveLength(0);
  });
});
