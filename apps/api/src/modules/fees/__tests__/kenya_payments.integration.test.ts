import { describe, it, expect } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool } from "../../../test/factories.js";
import {
  AcademicYear,
  Class,
  Section,
  Student,
  Enrollment,
  FeeInvoice,
  FeePayment,
  UnmatchedPayment,
} from "@fluxlearn/db";

bootIntegrationSuite();

async function loggedInAdmin(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken as string };
}

async function seedInvoice(schoolId: Types.ObjectId, adminId: Types.ObjectId) {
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
    admissionNumber: "S-300",
    firstName: "Wanjiku",
    lastName: "Kamau",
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
  const invoice = await FeeInvoice.create({
    schoolId,
    studentId: student._id,
    academicYearId: year._id,
    periodKey: "2026-Q1",
    invoiceNumber: "INV-2026-0001",
    paymentRef: "FL9K2M7P4XQ8",
    lines: [{ name: "Tuition", amount: 1000 }],
    totalAmount: 1000,
    amountPaid: 0,
    amountWaived: 0,
    dueDate: new Date("2026-07-01"),
    status: "pending",
    createdBy: adminId,
    updatedBy: adminId,
  });
  return { invoice, student };
}

describe("Kenya school-owned fee channels", () => {
  it("stores channel credentials privately and publishes only payment details", async () => {
    const a = await makeActiveSchool({
      name: "Nairobi Academy",
      adminEmail: "bursar@nairobi.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);

    const created = await agent
      .post("/api/v1/fee-payment-channels")
      .set("x-csrf-token", csrf)
      .send({
        kind: "mpesa_paybill",
        label: "Main PayBill",
        paybillNumber: "4089123",
        stkPushEnabled: true,
        credentials: {
          consumerKey: "super-secret-key",
          consumerSecret: "super-secret-secret",
          passkey: "super-secret-passkey",
        },
      });
    expect(created.status).toBe(201);
    const channel = created.body.data.channel;
    expect(channel.paybillNumber).toBe("4089123");
    expect(channel.stkPushEnabled).toBe(true);
    expect(created.body.data.callbackToken).toMatch(/^[0-9a-f]{48}$/u);
    expect(JSON.stringify(created.body)).not.toContain("super-secret");
    expect(JSON.stringify(channel)).not.toContain("callbackTokenHash");

    const bank = await agent
      .post("/api/v1/fee-payment-channels")
      .set("x-csrf-token", csrf)
      .send({
        kind: "bank_account",
        label: "Equity Fees",
        bankName: "Equity Bank",
        accountNumber: "0123456789012",
        branch: "Westlands",
      });
    expect(bank.status).toBe(201);

    const list = await agent.get("/api/v1/fee-payment-channels");
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);
    expect(JSON.stringify(list.body)).not.toContain("super-secret");
    expect(JSON.stringify(list.body)).not.toContain("callbackToken");

    await seedInvoice(a.school._id, a.admin._id);
    const instructions = await agent.get(
      `/api/v1/fee-invoices/${new Types.ObjectId().toString()}/payment-instructions`
    );
    expect(instructions.status).toBe(404);
  });

  it("publishes a short single-use reference and the school's channels per invoice", async () => {
    const a = await makeActiveSchool({
      name: "Mombasa Academy",
      adminEmail: "bursar@mombasa.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const created = await agent
      .post("/api/v1/fee-payment-channels")
      .set("x-csrf-token", csrf)
      .send({
        kind: "mpesa_paybill",
        label: "Fees PayBill",
        paybillNumber: "522533",
      });
    expect(created.status).toBe(201);
    const { invoice } = await seedInvoice(a.school._id, a.admin._id);

    const res = await agent.get(
      `/api/v1/fee-invoices/${invoice._id.toString()}/payment-instructions`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.paymentRef).toBe(invoice.paymentRef);
    expect(res.body.data.paymentRef.length).toBeLessThanOrEqual(12);
    expect(res.body.data.amountDue).toBe(1000);
    expect(res.body.data.payable).toBe(true);
    expect(res.body.data.channels[0].paybillNumber).toBe("522533");
    expect(JSON.stringify(res.body)).not.toContain("callbackToken");

    // Another school cannot read this invoice's instructions.
    const b = await makeActiveSchool({
      name: "Kisumu School",
      adminEmail: "bursar@kisumu.test",
    });
    const bAgent = await loggedInAdmin(b.admin.email, b.adminPassword);
    const cross = await bAgent.agent.get(
      `/api/v1/fee-invoices/${invoice._id.toString()}/payment-instructions`
    );
    expect(cross.status).toBe(404);
  });
});

describe("M-Pesa C2B webhooks", () => {
  it("matches by paymentRef, is idempotent, and rejects invalid tokens", async () => {
    const a = await makeActiveSchool({
      name: "Eldoret Academy",
      adminEmail: "bursar@eldoret.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const created = await agent
      .post("/api/v1/fee-payment-channels")
      .set("x-csrf-token", csrf)
      .send({ kind: "mpesa_paybill", label: "Fees", paybillNumber: "600100" });
    const channelId = created.body.data.channel.id as string;
    const token = created.body.data.callbackToken as string;
    const { invoice } = await seedInvoice(a.school._id, a.admin._id);

    // No session cookie or CSRF token - authenticated by the secret URL token.
    const bad = await request((await startTestEnv()).app).post(
      `/api/v1/payment-webhooks/mpesa/${channelId}/wrong-token`
    );
    expect(bad.status).toBe(404);

    const payload = {
      TransID: "SJK7X9Q2LM",
      TransAmount: 600,
      BillRefNumber: invoice.paymentRef,
      TransTime: "20260701120000",
      MSISDN: "254712345678",
      FirstName: "Jane",
      LastName: "Doe",
    };
    const webhook = async () =>
      request((await startTestEnv()).app)
        .post(`/api/v1/payment-webhooks/mpesa/${channelId}/${token}`)
        .send(payload);
    const first = await webhook();
    expect(first.status).toBe(200);
    const duplicate = await webhook();
    expect(duplicate.status).toBe(200);

    const payments = await FeePayment.find({ schoolId: a.school._id });
    expect(payments).toHaveLength(1);
    expect(payments[0]?.method).toBe("mpesa_paybill");
    expect(payments[0]?.source).toBe("mpesa_c2b");
    expect(payments[0]?.amount).toBe(600);
    const updated = await FeeInvoice.findById(invoice._id);
    expect(updated?.amountPaid).toBe(600);
    expect(updated?.status).toBe("partial");
  });

  it("parks a mistyped reference in the unmatched queue for manual allocation", async () => {
    const a = await makeActiveSchool({
      name: "Kakamega Academy",
      adminEmail: "bursar@kakamega.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const created = await agent
      .post("/api/v1/fee-payment-channels")
      .set("x-csrf-token", csrf)
      .send({ kind: "mpesa_paybill", label: "Fees", paybillNumber: "600200" });
    const channelId = created.body.data.channel.id as string;
    const token = created.body.data.callbackToken as string;
    const { invoice } = await seedInvoice(a.school._id, a.admin._id);

    const incoming = await request((await startTestEnv()).app)
      .post(`/api/v1/payment-webhooks/mpesa/${channelId}/${token}`)
      .send({
        TransID: "TYPO991",
        TransAmount: 400,
        BillRefNumber: "FL9K2M7P4XQ9",
      });
    expect(incoming.status).toBe(200);
    const queue = await agent.get("/api/v1/fee-payments/unmatched");
    expect(queue.body.data).toHaveLength(1);
    expect(queue.body.data[0].reason).toContain("No open invoice matched");

    const allocated = await agent
      .post(`/api/v1/fee-payments/unmatched/${queue.body.data[0]._id}/allocate`)
      .set("x-csrf-token", csrf)
      .send({ invoiceId: invoice._id.toString() });
    expect(allocated.status).toBe(200);
    expect((await FeeInvoice.findById(invoice._id))?.amountPaid).toBe(400);
    expect(
      (await UnmatchedPayment.findById(queue.body.data[0]._id))?.status
    ).toBe("allocated");
  });
});

describe("cheque clearing and bank statements", () => {
  it("credits an invoice only when a cheque clears, and reverses on bounce", async () => {
    const a = await makeActiveSchool({
      name: "Nyeri Academy",
      adminEmail: "bursar@nyeri.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const { invoice } = await seedInvoice(a.school._id, a.admin._id);

    const cheque = await agent
      .post("/api/v1/fee-payments")
      .set("x-csrf-token", csrf)
      .send({
        invoiceId: invoice._id.toString(),
        amount: 250,
        method: "cheque",
        reference: "CHQ-101",
      });
    expect(cheque.status).toBe(201);
    expect(cheque.body.data.payment.status).toBe("pending_clearing");
    expect((await FeeInvoice.findById(invoice._id))?.amountPaid).toBe(0);

    const cleared = await agent
      .post(`/api/v1/fee-payments/${cheque.body.data.payment._id}/clear`)
      .set("x-csrf-token", csrf);
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.invoice.amountPaid).toBe(250);

    const bounced = await agent
      .post("/api/v1/fee-payments")
      .set("x-csrf-token", csrf)
      .send({
        invoiceId: invoice._id.toString(),
        amount: 100,
        method: "cheque",
        reference: "CHQ-102",
      });
    expect(bounced.status).toBe(201);
    const reversed = await agent
      .post(`/api/v1/fee-payments/${bounced.body.data.payment._id}/bounce`)
      .set("x-csrf-token", csrf)
      .send({ reason: "Insufficient funds" });
    expect(reversed.status).toBe(200);
    expect(reversed.body.data.status).toBe("reversed");
    expect((await FeeInvoice.findById(invoice._id))?.amountPaid).toBe(250);
  });

  it("imports bank statement rows idempotently", async () => {
    const a = await makeActiveSchool({
      name: "Thika Academy",
      adminEmail: "bursar@thika.test",
    });
    const { agent, csrf } = await loggedInAdmin(a.admin.email, a.adminPassword);
    const { invoice } = await seedInvoice(a.school._id, a.admin._id);
    const body = {
      rows: [
        { amount: 500, reference: invoice.paymentRef, payerName: "Parent" },
      ],
    };

    const first = await agent
      .post("/api/v1/fee-payments/statement-import")
      .set("x-csrf-token", csrf)
      .send(body);
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({
      matched: 1,
      unmatched: 0,
      duplicates: 0,
    });

    const again = await agent
      .post("/api/v1/fee-payments/statement-import")
      .set("x-csrf-token", csrf)
      .send(body);
    expect(again.body.data).toEqual({
      matched: 0,
      unmatched: 0,
      duplicates: 1,
    });
    expect((await FeeInvoice.findById(invoice._id))?.amountPaid).toBe(500);
    expect(await FeePayment.countDocuments({ schoolId: a.school._id })).toBe(1);
  });
});
