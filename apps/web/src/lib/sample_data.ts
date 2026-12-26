function isoDaysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString();
}

function dayKey(daysAgo: number): string {
  return isoDaysAgo(daysAgo).slice(0, 10);
}

export const SAMPLE_SUMMARY = {
  counts: {
    students: 128,
    teachers: 18,
    staff: 9,
    parents: 96,
    classes: 6,
    sections: 14,
  },
  finance: {
    outstanding: 18420,
    collectedThisMonth: 42650,
    payrollPendingThisMonth: 9100,
    payrollPendingCount: 3,
  },
  attendance: {
    today: { present: 112, absent: 8, late: 6, excused: 2 },
    sectionsMarkedToday: 11,
  },
  setup: {
    academicYears: 3,
    currentAcademicYear: "2026-2027",
    subjects: 25,
    enrolledStudents: 120,
  },
  feesTrend: Array.from({ length: 14 }, (_, index) => ({
    _id: dayKey(13 - index),
    total: 900 + ((index * 370) % 1800),
  })),
};

export const SAMPLE_PLATFORM = {
  counts: { total: 18, pending: 4, active: 11, suspended: 2, rejected: 1 },
  signupsByMonth: Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - (5 - index));
    return {
      month: date.toISOString().slice(0, 7),
      total: [1, 2, 4, 3, 5, 3][index] ?? 1,
    };
  }),
  recentSignups: [
    {
      id: "sample-school-1",
      name: "North Ridge School",
      type: "k12",
      status: "pending_approval" as const,
      createdAt: isoDaysAgo(1),
    },
    {
      id: "sample-school-2",
      name: "Harbor College",
      type: "college",
      status: "active" as const,
      createdAt: isoDaysAgo(4),
    },
    {
      id: "sample-school-3",
      name: "Lumen Coaching",
      type: "coaching",
      status: "active" as const,
      createdAt: isoDaysAgo(9),
    },
    {
      id: "sample-school-4",
      name: "Cedar Primary",
      type: "k12",
      status: "suspended" as const,
      createdAt: isoDaysAgo(16),
    },
    {
      id: "sample-school-5",
      name: "Westline Academy",
      type: "k12",
      status: "rejected" as const,
      createdAt: isoDaysAgo(21),
    },
  ],
};

export const SAMPLE_SCHOOLS = [
  {
    _id: "sample-school-1",
    name: "North Ridge School",
    type: "k12",
    contactEmail: "fluxlearn@reactbd.com",
    expectedStudentCount: 420,
    status: "pending_approval" as const,
    createdAt: isoDaysAgo(1),
  },
  {
    _id: "sample-school-2",
    name: "Harbor College",
    type: "college",
    contactEmail: "office@harbor.example",
    expectedStudentCount: 860,
    status: "active" as const,
    createdAt: isoDaysAgo(4),
  },
  {
    _id: "sample-school-3",
    name: "Lumen Coaching",
    type: "coaching",
    contactEmail: "hello@lumen.example",
    expectedStudentCount: 140,
    status: "active" as const,
    createdAt: isoDaysAgo(9),
  },
  {
    _id: "sample-school-4",
    name: "Cedar Primary",
    type: "k12",
    contactEmail: "admin@cedar.example",
    expectedStudentCount: 210,
    status: "suspended" as const,
    createdAt: isoDaysAgo(16),
  },
  {
    _id: "sample-school-5",
    name: "Westline Academy",
    type: "k12",
    contactEmail: "info@westline.example",
    expectedStudentCount: 300,
    status: "rejected" as const,
    createdAt: isoDaysAgo(21),
  },
];

// Static samples for lists the demo school (lib/demo) does not serve yet -
// finance. School setup, people, attendance, and academics come from the
// demo school so they can be edited and stay consistent with each other.
// Finance pages are not sample pages (lib/demo/mode.ts isDemoPage), so these
// only back usePagedList's fallback for a sample page listing a non-demo path.
export const SAMPLE_LISTS: Record<string, object[]> = {
  "fee-structures": [
    {
      _id: "sample-fee-1",
      name: "Tuition - Term 1",
      frequency: "one_time",
      totalAmount: 1200,
    },
    {
      _id: "sample-fee-2",
      name: "Transport - Monthly",
      frequency: "monthly",
      totalAmount: 80,
    },
  ],
  "fee-invoices": [
    {
      _id: "sample-inv-1",
      invoiceNumber: "INV-1042",
      periodKey: "2026-04",
      status: "pending",
      totalAmount: 1200,
      amountPaid: 0,
      dueDate: "2026-04-30",
    },
    {
      _id: "sample-inv-2",
      invoiceNumber: "INV-1043",
      periodKey: "2026-04",
      status: "partial",
      totalAmount: 1200,
      amountPaid: 400,
      dueDate: "2026-04-30",
    },
  ],
  "fee-payments": [
    {
      _id: "sample-pay-1",
      receiptNumber: "RCT-220",
      amount: 400,
      receivedAt: isoDaysAgo(2),
      method: "bank_transfer",
    },
    {
      _id: "sample-pay-2",
      receiptNumber: "RCT-221",
      amount: 80,
      receivedAt: isoDaysAgo(6),
      method: "cash",
    },
  ],
  "salary-structures": [
    {
      _id: "sample-sal-1",
      name: "Teacher - Grade 1",
      baseAmount: 45000,
      components: [
        { name: "Housing allowance", amount: 5000, kind: "earning" },
        { name: "Tax", amount: 2000, kind: "deduction" },
      ],
    },
  ],
  "salary-records": [
    {
      _id: "sample-run-1",
      payslipNumber: "PS-104",
      month: 4,
      year: 2026,
      netAmount: 48000,
      status: "pending",
    },
    {
      _id: "sample-run-2",
      payslipNumber: "PS-105",
      month: 3,
      year: 2026,
      netAmount: 46000,
      status: "paid",
    },
  ],
};
