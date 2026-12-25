// Offline checks for the demo dataset: every document passes its Mongoose
// schema, nothing collides with a unique index, and every reference points at
// a document that exists. No database needed.

import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  AcademicYear,
  AttendanceRecord,
  AuditLog,
  Class,
  Enrollment,
  Exam,
  FeeInvoice,
  FeePayment,
  FeeStructure,
  Grade,
  Notification,
  Parent,
  Remark,
  SalaryRecord,
  SalaryStructure,
  School,
  Section,
  Staff,
  StaffAttendance,
  Student,
  Subject,
  Teacher,
  User,
  _resetMasterKeyCacheForTests,
} from "@fluxlearn/db";
import { strongPassword } from "@fluxlearn/validation/common";
import {
  DEMO_DEFAULT_PASSWORD,
  DEMO_EMAIL_DOMAINS,
  DEMO_SCHOOL_EMAIL,
  DEMO_SUPER_ADMIN_EMAIL,
  buildDemoDataset,
  type DemoDataset,
} from "./demo_school.js";

const NOW = new Date("2026-11-01T08:30:00Z");

// Just enough of a Mongoose model to build a document and validate it.
type Validatable = new (doc: never) => {
  validateSync: () => { message: string } | null | undefined;
};
let data: DemoDataset;

beforeAll(() => {
  process.env.ENCRYPTION_MASTER_KEY = randomBytes(32).toString("base64");
  _resetMasterKeyCacheForTests();
  data = buildDemoDataset({ now: NOW, students: 500 });
});

const key = (...parts: unknown[]) => parts.map(String).join("|");
function expectUnique(values: string[], label: string): void {
  const dupes = values.filter((v, i) => values.indexOf(v) !== i);
  expect(dupes, `${label} must be unique`).toEqual([]);
}

describe("demo dataset - shape", () => {
  it("has the promised size", () => {
    expect(data.students).toHaveLength(500);
    expect(data.enrollments).toHaveLength(500);
    expect(data.classes.map((c) => c.name)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Grade ${i + 1}`)
    );
    expect(data.sections).toHaveLength(20);
    expect(data.teachers).toHaveLength(30);
    expect(data.staff).toHaveLength(10);
    expect(data.parents.length).toBeGreaterThan(400);
    expect(data.schools.map((s) => s.status).sort()).toEqual([
      "active",
      "pending_approval",
      "pending_approval",
      "suspended",
    ]);
  });

  it("fills every section without exceeding capacity", () => {
    for (const section of data.sections) {
      const n = data.enrollments.filter((e) =>
        e.sectionId.equals(section._id)
      ).length;
      expect(n).toBe(25);
      expect(n).toBeLessThanOrEqual(section.capacity);
    }
  });

  it("gives every role a sign-in on a reserved demo domain", () => {
    const emails = data.users.map((u) => u.email);
    expectUnique(emails, "emails");
    for (const e of emails) {
      expect(
        DEMO_EMAIL_DOMAINS.some((d) => e.endsWith(`@${d}`)),
        e
      ).toBe(true);
    }
    const roles = (email: string) => {
      const u = data.users.find((x) => x.email === email)!;
      return data.memberships
        .filter((m) => m.userId.equals(u._id))
        .map((m) => m.role);
    };
    expect(roles(DEMO_SUPER_ADMIN_EMAIL)).toEqual(["super_admin"]);
    expect(roles(DEMO_SCHOOL_EMAIL)).toEqual(["school_admin"]);
    for (const r of [
      "principal",
      "vice_principal",
      "accountant",
      "teacher",
      "student",
      "parent",
      "staff",
    ]) {
      expect(
        data.memberships.some((m) => m.role === r),
        r
      ).toBe(true);
    }
    for (const login of data.logins) {
      expect(emails).toContain(login.email);
    }
    expect(strongPassword.safeParse(DEMO_DEFAULT_PASSWORD).success).toBe(true);
  });

  it("leaves pending applicants inactive and without roles, like a real signup", () => {
    for (const school of data.schools.filter(
      (s) => s.status === "pending_approval"
    )) {
      const owner = data.users.find((u) => u._id.equals(school.ownerUserId))!;
      expect(owner.isActive).toBe(false);
      expect(data.memberships.some((m) => m.userId.equals(owner._id))).toBe(
        false
      );
    }
  });

  it("is deterministic for the same day", () => {
    const again = buildDemoDataset({ now: NOW, students: 500 });
    expect(again.students.map((s) => s.firstName + s.lastName)).toEqual(
      data.students.map((s) => s.firstName + s.lastName)
    );
    expect(again.grades.map((g) => g.marksObtained)).toEqual(
      data.grades.map((g) => g.marksObtained)
    );
  });
});

describe("demo dataset - passes the Mongoose schemas", () => {
  const cases: [string, () => [Validatable, unknown[]]][] = [
    [
      "users",
      () => [
        User as unknown as Validatable,
        data.users.map((u) => ({ ...u, passwordHash: "x" })),
      ],
    ],
    ["schools", () => [School as unknown as Validatable, data.schools]],
    [
      "academic years",
      () => [AcademicYear as unknown as Validatable, data.academicYears],
    ],
    ["subjects", () => [Subject as unknown as Validatable, data.subjects]],
    ["classes", () => [Class as unknown as Validatable, data.classes]],
    ["sections", () => [Section as unknown as Validatable, data.sections]],
    ["teachers", () => [Teacher as unknown as Validatable, data.teachers]],
    ["students", () => [Student as unknown as Validatable, data.students]],
    ["parents", () => [Parent as unknown as Validatable, data.parents]],
    ["staff", () => [Staff as unknown as Validatable, data.staff]],
    [
      "enrollments",
      () => [Enrollment as unknown as Validatable, data.enrollments],
    ],
    [
      "attendance",
      () => [AttendanceRecord as unknown as Validatable, data.attendance],
    ],
    [
      "staff attendance",
      () => [StaffAttendance as unknown as Validatable, data.staffAttendance],
    ],
    ["exams", () => [Exam as unknown as Validatable, data.exams]],
    ["grades", () => [Grade as unknown as Validatable, data.grades]],
    ["remarks", () => [Remark as unknown as Validatable, data.remarks]],
    [
      "fee structures",
      () => [FeeStructure as unknown as Validatable, data.feeStructures],
    ],
    [
      "fee invoices",
      () => [FeeInvoice as unknown as Validatable, data.feeInvoices],
    ],
    [
      "fee payments",
      () => [FeePayment as unknown as Validatable, data.feePayments],
    ],
    [
      "salary structures",
      () => [SalaryStructure as unknown as Validatable, data.salaryStructures],
    ],
    [
      "salary records",
      () => [SalaryRecord as unknown as Validatable, data.salaryRecords],
    ],
    [
      "notifications",
      () => [Notification as unknown as Validatable, data.notifications],
    ],
    ["audit logs", () => [AuditLog as unknown as Validatable, data.auditLogs]],
  ];
  it.each(cases)("%s", (_label, get) => {
    const [model, docs] = get();
    expect(docs.length).toBeGreaterThan(0);
    for (const doc of docs) {
      const err = new model(doc as never).validateSync();
      expect(err?.message, JSON.stringify(doc).slice(0, 200)).toBeUndefined();
    }
  });

  it("encrypts PII through the schema setters", () => {
    const doc = new Student(data.students[0] as never);
    expect(
      doc.phone === null || typeof doc.phone?.ciphertext === "string"
    ).toBe(true);
    expect(typeof doc.address?.ciphertext).toBe("string");
  });
});

describe("demo dataset - unique indexes", () => {
  it("never collides", () => {
    expectUnique(
      data.students.map((s) => s.admissionNumber),
      "admission numbers"
    );
    expectUnique(
      data.teachers.map((t) => t.employeeId),
      "teacher employee IDs"
    );
    expectUnique(
      data.teachers.map((t) => t.userId.toString()),
      "teacher accounts"
    );
    expectUnique(
      data.staff.map((s) => s.employeeId),
      "staff employee IDs"
    );
    expectUnique(
      data.subjects.map((s) => s.code),
      "subject codes"
    );
    expectUnique(
      data.classes.map((c) => key(c.academicYearId, c.name)),
      "class names"
    );
    expectUnique(
      data.sections.map((s) => key(s.classId, s.name)),
      "section names"
    );
    expectUnique(
      data.enrollments.map((e) => key(e.studentId, e.academicYearId)),
      "enrollments"
    );
    expectUnique(
      data.attendance.map((a) =>
        key(a.date.toISOString(), a.sectionId, a.studentId)
      ),
      "attendance"
    );
    expectUnique(
      data.staffAttendance.map((a) =>
        key(a.date.toISOString(), a.teacherId, a.staffId)
      ),
      "staff attendance"
    );
    expectUnique(
      data.grades.map((g) => key(g.examId, g.studentId, g.subjectId)),
      "grades"
    );
    expectUnique(
      data.exams.map((e) => key(e.academicYearId, e.name)),
      "exams"
    );
    expectUnique(
      data.feeInvoices.map((i) =>
        key(i.studentId, i.feeStructureId, i.periodKey)
      ),
      "invoices per period"
    );
    expectUnique(
      data.feeInvoices.map((i) => i.invoiceNumber),
      "invoice numbers"
    );
    expectUnique(
      data.feePayments.map((p) => p.receiptNumber),
      "receipt numbers"
    );
    expectUnique(
      data.salaryRecords.map((r) => r.payslipNumber),
      "payslip numbers"
    );
    expectUnique(
      data.salaryRecords.map((r) =>
        key(r.teacherId, r.staffId, r.year, r.month)
      ),
      "salary per month"
    );
    expectUnique(
      data.feeStructures.map((f) => key(f.academicYearId, f.name)),
      "fee structures"
    );
    expectUnique(
      data.salaryStructures.map((s) => s.name),
      "salary structures"
    );
  });
});

describe("demo dataset - references and arithmetic", () => {
  const ids = (rows: { _id: { toString(): string } }[]) =>
    new Set(rows.map((r) => r._id.toString()));

  it("points only at documents that exist", () => {
    const students = ids(data.students);
    const sections = ids(data.sections);
    const teachers = ids(data.teachers);
    const users = ids(data.users);
    for (const e of data.enrollments) {
      expect(students.has(e.studentId.toString())).toBe(true);
      expect(sections.has(e.sectionId.toString())).toBe(true);
    }
    for (const c of data.classes)
      expect(teachers.has(c.classTeacherId!.toString())).toBe(true);
    for (const s of data.sections)
      expect(teachers.has(s.teacherId!.toString())).toBe(true);
    for (const t of data.teachers)
      expect(users.has(t.userId.toString())).toBe(true);
    for (const m of data.memberships)
      expect(users.has(m.userId.toString())).toBe(true);
    // Attendance is recorded against the section the student is enrolled in.
    const sectionOf = new Map(
      data.enrollments.map((e) => [
        e.studentId.toString(),
        e.sectionId.toString(),
      ])
    );
    for (const a of data.attendance) {
      expect(sectionOf.get(a.studentId.toString())).toBe(
        a.sectionId.toString()
      );
    }
  });

  it("mirrors parent <-> child links", () => {
    for (const p of data.parents) {
      for (const child of p.childIds) {
        const s = data.students.find((x) => x._id.equals(child))!;
        expect(s.parentIds.some((id) => id.equals(p._id))).toBe(true);
      }
    }
    for (const s of data.students)
      expect(s.parentIds.length).toBeGreaterThan(0);
  });

  it("keeps fees, payroll, and grades internally consistent", () => {
    for (const f of data.feeStructures) {
      expect(f.totalAmount).toBe(f.items.reduce((n, i) => n + i.amount, 0));
    }
    const paidByInvoice = new Map<string, number>();
    for (const p of data.feePayments) {
      paidByInvoice.set(
        p.invoiceId.toString(),
        (paidByInvoice.get(p.invoiceId.toString()) ?? 0) + p.amount
      );
      expect(p.receivedAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
    }
    for (const inv of data.feeInvoices) {
      const paid = paidByInvoice.get(inv._id.toString()) ?? 0;
      expect(paid).toBeCloseTo(inv.amountPaid, 2);
      const expected =
        paid >= inv.totalAmount ? "paid" : paid > 0 ? "partial" : "pending";
      expect(inv.status).toBe(expected);
    }
    for (const r of data.salaryRecords) {
      expect(r.netAmount).toBe(r.baseAmount + r.earnings - r.deductions);
      expect(r.status === "paid").toBe(r.paidAt !== null);
    }
    for (const g of data.grades) {
      const expected =
        g.percentage >= 80
          ? "EE"
          : g.percentage >= 60
            ? "ME"
            : g.percentage >= 40
              ? "AE"
              : "BE";
      expect(g.letter).toBe(expected);
    }
  });

  it("dates attendance inside the current year, up to today", () => {
    const year = data.academicYears.find((y) => y.isCurrent)!;
    const today = Date.UTC(2026, 10, 1);
    for (const a of data.attendance) {
      expect(a.date.getTime()).toBeGreaterThanOrEqual(year.startDate.getTime());
      expect(a.date.getTime()).toBeLessThanOrEqual(today);
    }
    const todays = data.attendance.filter((a) => a.date.getTime() === today);
    expect(todays.length).toBeGreaterThan(0);
    expect(todays.length).toBeLessThan(500); // a few registers left to take during a demo
  });

  it("dates every exam end on or after its start, with the final still ahead", () => {
    for (const exam of data.exams) {
      expect(exam.endDate.getTime(), exam.name).toBeGreaterThanOrEqual(
        exam.startDate.getTime()
      );
    }
    const final = data.exams.find(
      (e) => e.name === "Term 1 - End-Term Assessment"
    )!;
    expect(final.startDate.getTime()).toBeGreaterThan(NOW.getTime());
  });
});
