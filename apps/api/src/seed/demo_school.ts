// Demo dataset for presenting fluxlearn: a platform super admin, one fully set up
// school ("Greenfield International School") with every role, 500 students,
// and three other tenants in other states (two applications awaiting
// approval, one suspended) so every super-admin screen has something to show.
//
// This module is pure: it builds plain documents with pre-assigned ObjectIds
// and no database access, so it can be validated offline. Values derive from
// a seeded PRNG, so two runs on the same day produce the same school; dates
// are relative to `now` so attendance, fees and payroll always look current.

import { Types } from "mongoose";
import type { AttendanceStatus } from "@fluxlearn/db";
import type { Role as RoleKey } from "@fluxlearn/types/roles";

export const DEMO_DEFAULT_PASSWORD = "Fluxlearn@2026";
export const DEMO_SCHOOL_NAME = "Greenfield International School";
export const DEMO_SCHOOL_EMAIL = "admin@greenfield.example";
export const DEMO_SUPER_ADMIN_EMAIL = "superadmin@fluxlearn.example";
// Every account the seed creates uses one of these reserved (RFC 2606)
// domains, so `--reset` can find them and no real inbox is ever addressed.
// `sunrise.example` is the docs tutorial's "Sunrise Academy" (built by hand
// in the app, not by the seed); it is reserved too so `--reset` clears it.
export const DEMO_EMAIL_DOMAINS = [
  "fluxlearn.example",
  "greenfield.example",
  "riverside.example",
  "lakeside.example",
  "hilltop.example",
  "sunrise.example",
] as const;

export interface BuildOptions {
  now: Date;
  /** Students in the main school. Spread evenly over 20 sections. */
  students: number;
}

type Id = Types.ObjectId;

interface Audit {
  createdBy: Id | null;
  updatedBy: Id | null;
  deletedAt: null;
}

export interface SeedUser {
  _id: Id;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  isPlatformUser: boolean;
  emailVerifiedAt: Date | null;
  authProviders: ["password"];
}
export interface SeedMembership {
  userId: Id;
  role: RoleKey;
  schoolId: Id | null;
}
export interface SeedSchool extends Audit {
  _id: Id;
  name: string;
  type: "school" | "college" | "institute" | "coaching";
  address: string;
  contactEmail: string;
  contactPhone: string;
  expectedStudentCount: number;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  approvedAt: Date | null;
  approvedBy: Id | null;
  suspendedAt: Date | null;
  suspendedReason: string | null;
  ownerUserId: Id;
  locale: string;
  currency: string;
  createdAt: Date;
}
interface Tenant extends Audit {
  _id: Id;
  schoolId: Id;
}
export interface SeedAcademicYear extends Tenant {
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
}
export interface SeedSubject extends Tenant {
  name: string;
  code: string;
  description: string;
}
export interface SeedClass extends Tenant {
  academicYearId: Id;
  name: string;
  description: string;
  classTeacherId: Id | null;
  subjectIds: Id[];
}
export interface SeedSection extends Tenant {
  classId: Id;
  name: string;
  capacity: number;
  teacherId: Id | null;
}
interface Pii {
  phone: string | null;
  dateOfBirth: string | null;
  address: string | null;
}
export interface SeedTeacher extends Tenant, Pii {
  userId: Id;
  employeeId: string;
  firstName: string;
  lastName: string;
  qualification: string;
  subjectIds: Id[];
  joinedAt: Date;
}
export interface SeedStudent extends Tenant, Pii {
  userId: Id | null;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: "male" | "female";
  parentIds: Id[];
}
export interface SeedParent extends Tenant {
  userId: Id | null;
  firstName: string;
  lastName: string;
  relation: "father" | "mother" | "guardian";
  occupation: string;
  phone: string | null;
  address: string | null;
  childIds: Id[];
}
export interface SeedStaff extends Tenant, Pii {
  userId: Id | null;
  employeeId: string;
  firstName: string;
  lastName: string;
  designation: string;
  department: string;
  joinedAt: Date;
}
export interface SeedEnrollment extends Tenant {
  studentId: Id;
  academicYearId: Id;
  sectionId: Id;
  rollNumber: string;
  status: "active";
  enrolledAt: Date;
  endedAt: null;
}
export interface SeedAttendance extends Tenant {
  date: Date;
  sectionId: Id;
  classId: Id;
  academicYearId: Id;
  studentId: Id;
  status: AttendanceStatus;
  note: string;
  markedById: Id;
}
export interface SeedStaffAttendance extends Tenant {
  date: Date;
  teacherId: Id | null;
  staffId: Id | null;
  status: AttendanceStatus;
  note: string;
  markedById: Id;
}
export interface SeedExam extends Tenant {
  academicYearId: Id;
  name: string;
  startDate: Date;
  endDate: Date;
  maxMarks: number;
  subjectIds: Id[];
  classIds: Id[];
  description: string;
}
export interface SeedGrade extends Tenant {
  examId: Id;
  studentId: Id;
  subjectId: Id;
  sectionId: Id;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  letter: string;
  remark: string;
  enteredById: Id;
}
export interface SeedRemark extends Tenant {
  studentId: Id;
  examId: Id | null;
  sectionId: Id | null;
  type: "behavior" | "academic" | "attendance" | "general";
  visibility: "private" | "parent" | "public";
  body: string;
  authorId: Id;
  authorRoleAtTime: string;
}
export interface SeedFeeStructure extends Tenant {
  academicYearId: Id;
  name: string;
  classId: null;
  frequency: "monthly";
  dueDayOfPeriod: number;
  items: { name: string; amount: number; description: string }[];
  totalAmount: number;
  description: string;
}
export interface SeedFeeInvoice extends Tenant {
  studentId: Id;
  academicYearId: Id;
  feeStructureId: Id;
  periodKey: string;
  invoiceNumber: string;
  paymentRef: string;
  lines: { name: string; amount: number }[];
  totalAmount: number;
  amountPaid: number;
  amountWaived: number;
  dueDate: Date;
  status: "pending" | "partial" | "paid";
  notes: string;
}
export interface SeedFeePayment extends Tenant {
  invoiceId: Id;
  studentId: Id;
  amount: number;
  method: "cash" | "bank_transfer" | "online" | "cheque";
  reference: string;
  receivedAt: Date;
  receiptNumber: string;
  receivedById: Id;
  isWaiver: false;
  notes: string;
  createdAt: Date;
}
export interface SeedSalaryStructure extends Tenant {
  name: string;
  baseAmount: number;
  components: { name: string; amount: number; kind: "earning" | "deduction" }[];
  description: string;
}
export interface SeedSalaryRecord extends Tenant {
  teacherId: Id | null;
  staffId: Id | null;
  structureId: Id;
  year: number;
  month: number;
  baseAmount: number;
  earnings: number;
  deductions: number;
  netAmount: number;
  components: { name: string; amount: number; kind: "earning" | "deduction" }[];
  payslipNumber: string;
  status: "pending" | "paid";
  paidAt: Date | null;
  paymentReference: string;
  paymentMethod: "bank_transfer" | null;
  notes: string;
}
export interface SeedNotification {
  _id: Id;
  schoolId: Id | null;
  userId: Id;
  type: "school.signup" | "school.approved" | "system";
  title: string;
  body: string;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}
export interface SeedAuditLog {
  schoolId: Id | null;
  actorId: Id;
  actorRoleAtTime: string;
  action: string;
  resource: string;
  resourceId: Id | null;
  before: null;
  after: Record<string, unknown>;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

/** A sign-in account worth showing in the credentials table. */
export interface DemoLogin {
  role: string;
  email: string;
  note: string;
}

export interface DemoDataset {
  users: SeedUser[];
  memberships: SeedMembership[];
  schools: SeedSchool[];
  mainSchoolId: Id;
  /** Schools that need their tenant roles created (active + suspended). */
  approvedSchoolIds: Id[];
  academicYears: SeedAcademicYear[];
  subjects: SeedSubject[];
  classes: SeedClass[];
  sections: SeedSection[];
  teachers: SeedTeacher[];
  students: SeedStudent[];
  parents: SeedParent[];
  staff: SeedStaff[];
  enrollments: SeedEnrollment[];
  attendance: SeedAttendance[];
  staffAttendance: SeedStaffAttendance[];
  exams: SeedExam[];
  grades: SeedGrade[];
  remarks: SeedRemark[];
  feeStructures: SeedFeeStructure[];
  feeInvoices: SeedFeeInvoice[];
  feePayments: SeedFeePayment[];
  salaryStructures: SeedSalaryStructure[];
  salaryRecords: SeedSalaryRecord[];
  notifications: SeedNotification[];
  auditLogs: SeedAuditLog[];
  logins: DemoLogin[];
}

// ── small utilities ─────────────────────────────────────────────────────────

// mulberry32 - tiny deterministic PRNG.
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dayUtc(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  );
}
function addDays(d: Date, days: number): Date {
  const x = new Date(d.getTime());
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}
function ym(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}
function money(n: number): number {
  return Math.round(n * 100) / 100;
}
function pick<T>(list: readonly T[], index: number): T {
  return list[((index % list.length) + list.length) % list.length]!;
}
function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/gu, "");
}
// Kenya's CBC performance levels: Exceeding, Meeting, Approaching, Below Expectations.
function kenyanGradeFor(percentage: number): string {
  if (percentage >= 80) return "EE";
  if (percentage >= 60) return "ME";
  if (percentage >= 40) return "AE";
  return "BE";
}

const FEMALE = [
  "Wanjiku",
  "Nyambura",
  "Akinyi",
  "Atieno",
  "Chebet",
  "Jepkosgei",
  "Nasimiyu",
  "Nafula",
  "Muthoni",
  "Wangari",
  "Nyaboke",
  "Achieng",
  "Adhiambo",
  "Awuor",
  "Jerono",
  "Naliaka",
  "Faith",
  "Mercy",
  "Grace",
  "Esther",
  "Ruth",
  "Ann",
  "Jane",
  "Mary",
  "Cynthia",
  "Lilian",
  "Winnie",
  "Beatrice",
  "Sharon",
  "Joyce",
  "Brenda",
  "Purity",
  "Damaris",
  "Everlyne",
  "Hellen",
  "Rose",
  "Judith",
  "Caroline",
  "Maureen",
  "Nancy",
] as const;
const MALE = [
  "Mutua",
  "Mulwa",
  "Kipchoge",
  "Kiprono",
  "Kiprotich",
  "Kibet",
  "Cheruiyot",
  "Ochieng",
  "Odhiambo",
  "Onyango",
  "Owino",
  "Otieno",
  "Kamau",
  "Mwangi",
  "Kimani",
  "Maina",
  "Njoroge",
  "Kariuki",
  "Musyoka",
  "Muthoka",
  "Wekesa",
  "Wafula",
  "Wanyama",
  "Barasa",
  "Moses",
  "Peter",
  "Samuel",
  "Daniel",
  "Joseph",
  "Geoffrey",
  "Dennis",
  "Collins",
  "Victor",
  "Brian",
  "Kelvin",
  "Elijah",
  "Paul",
  "John",
  "Michael",
  "Stephen",
] as const;
const LAST = [
  "Mulwa",
  "Mutua",
  "Nyaboke",
  "Mwangi",
  "Kamau",
  "Wanjiku",
  "Njoroge",
  "Kariuki",
  "Kimani",
  "Mbugua",
  "Kilonzo",
  "Mutiso",
  "Musyoka",
  "Muthoka",
  "Ochieng",
  "Odhiambo",
  "Onyango",
  "Otieno",
  "Owino",
  "Achieng",
  "Wafula",
  "Wekesa",
  "Wanyama",
  "Barasa",
  "Simiyu",
  "Kipchoge",
  "Kiprono",
  "Kiprotich",
  "Cheruiyot",
  "Kibet",
  "Rotich",
  "Langat",
  "Koech",
  "Chepkwony",
  "Njeri",
  "Wambui",
  "Wangari",
  "Muthoni",
  "Atieno",
  "Akinyi",
  "Shah",
  "Patel",
  "Omondi",
  "Osoro",
  "Nyaga",
  "Muriuki",
  "Karimi",
  "Gitau",
] as const;
const STREETS = [
  "Kenyatta Avenue",
  "Moi Avenue",
  "Ngong Road",
  "Thika Road",
  "Waiyaki Way",
  "Tom Mboya Street",
  "Jogoo Road",
  "Langata Road",
  "Outer Ring Road",
  "Kiambu Road",
] as const;
const OCCUPATIONS = [
  "Teacher",
  "Nurse",
  "Farmer",
  "Shop owner",
  "Accountant",
  "Engineer",
  "Doctor",
  "Civil servant",
  "Trader",
  "Boda boda rider",
  "Police officer",
  "Pharmacist",
  "Driver",
  "Tailor",
  "Mason",
  "Software developer",
] as const;

// ── the builder ─────────────────────────────────────────────────────────────

export function buildDemoDataset({
  now,
  students: studentCount,
}: BuildOptions): DemoDataset {
  const rnd = prng(20260601);
  const today = dayUtc(now);
  const yearStart =
    today.getUTCMonth() >= 5
      ? today.getUTCFullYear()
      : today.getUTCFullYear() - 1;
  const t = (d: number) => addDays(today, -d);

  // ── platform accounts ──
  const users: SeedUser[] = [];
  const memberships: SeedMembership[] = [];
  const logins: DemoLogin[] = [];
  const user = (
    email: string,
    firstName: string,
    lastName: string,
    opts: { platform?: boolean; active?: boolean } = {}
  ): SeedUser => {
    const u: SeedUser = {
      _id: new Types.ObjectId(),
      email,
      firstName,
      lastName,
      isActive: opts.active ?? true,
      isPlatformUser: opts.platform ?? false,
      emailVerifiedAt: opts.active === false ? null : t(120),
      authProviders: ["password"],
    };
    users.push(u);
    return u;
  };

  const superAdmin = user(DEMO_SUPER_ADMIN_EMAIL, "Mutua", "Mulwa", {
    platform: true,
  });
  memberships.push({
    userId: superAdmin._id,
    role: "super_admin",
    schoolId: null,
  });
  logins.push({
    role: "Super admin",
    email: superAdmin.email,
    note: "Platform: approve, suspend, and audit schools",
  });

  // ── schools ──
  const admin = user(DEMO_SCHOOL_EMAIL, "Nyaboke", "Mutua");
  const mainSchoolId = new Types.ObjectId();
  const audit = (by: Id | null = admin._id): Audit => ({
    createdBy: by,
    updatedBy: by,
    deletedAt: null,
  });
  const tenant = (): Tenant => ({
    _id: new Types.ObjectId(),
    schoolId: mainSchoolId,
    ...audit(),
  });

  const schools: SeedSchool[] = [
    {
      _id: mainSchoolId,
      name: DEMO_SCHOOL_NAME,
      type: "school",
      address: "Greenfield Road, Karen, Nairobi",
      contactEmail: DEMO_SCHOOL_EMAIL,
      contactPhone: "+254 20 271 2000",
      expectedStudentCount: studentCount,
      status: "active",
      approvedAt: t(150),
      approvedBy: superAdmin._id,
      suspendedAt: null,
      suspendedReason: null,
      ownerUserId: admin._id,
      locale: "en-KE",
      currency: "KES",
      createdAt: t(155),
      ...audit(superAdmin._id),
    },
  ];
  const otherSchool = (
    name: string,
    type: SeedSchool["type"],
    domain: string,
    status: SeedSchool["status"],
    ownerName: [string, string],
    daysAgo: number,
    expected: number
  ): SeedSchool => {
    const pending = status === "pending_approval";
    const owner = user(`owner@${domain}`, ownerName[0], ownerName[1], {
      active: !pending,
    });
    const s: SeedSchool = {
      _id: new Types.ObjectId(),
      name,
      type,
      address: `${10 + daysAgo} Moi Avenue, Nairobi`,
      contactEmail: owner.email,
      contactPhone: `+254 20 271 ${3000 + daysAgo}`,
      expectedStudentCount: expected,
      status,
      approvedAt: pending ? null : t(daysAgo - 2),
      approvedBy: pending ? null : superAdmin._id,
      suspendedAt: status === "suspended" ? t(9) : null,
      suspendedReason:
        status === "suspended"
          ? "Subscription payment overdue by 60 days."
          : null,
      ownerUserId: owner._id,
      locale: "en-KE",
      currency: "KES",
      createdAt: t(daysAgo),
      ...audit(owner._id),
    };
    schools.push(s);
    if (!pending)
      memberships.push({
        userId: owner._id,
        role: "school_admin",
        schoolId: s._id,
      });
    return s;
  };
  const riverside = otherSchool(
    "Riverside Academy",
    "school",
    "riverside.example",
    "pending_approval",
    ["Daniel", "Kariuki"],
    3,
    320
  );
  const lakeside = otherSchool(
    "Lakeside Coaching Centre",
    "coaching",
    "lakeside.example",
    "pending_approval",
    ["Priya", "Shah"],
    1,
    120
  );
  const hilltop = otherSchool(
    "Hilltop College",
    "college",
    "hilltop.example",
    "suspended",
    ["Moses", "Ochieng"],
    90,
    800
  );
  logins.push({
    role: "Applicant (pending)",
    email: riverside.contactEmail,
    note: "Can sign in after the super admin approves Riverside Academy",
  });

  // ── main school: people with sign-ins ──
  memberships.push({
    userId: admin._id,
    role: "school_admin",
    schoolId: mainSchoolId,
  });
  logins.push({
    role: "School admin",
    email: admin.email,
    note: `Owner of ${DEMO_SCHOOL_NAME}`,
  });
  const principal = user("principal@greenfield.example", "Samuel", "Kiprotich");
  memberships.push({
    userId: principal._id,
    role: "principal",
    schoolId: mainSchoolId,
  });
  logins.push({
    role: "Principal",
    email: principal.email,
    note: "Academic head",
  });
  const vice = user("viceprincipal@greenfield.example", "Esther", "Wanjiku");
  memberships.push({
    userId: vice._id,
    role: "vice_principal",
    schoolId: mainSchoolId,
  });
  logins.push({
    role: "Vice principal",
    email: vice.email,
    note: "Read-mostly academic access",
  });
  const accountant = user("accountant@greenfield.example", "Patrick", "Kamau");
  memberships.push({
    userId: accountant._id,
    role: "accountant",
    schoolId: mainSchoolId,
  });
  logins.push({
    role: "Accountant",
    email: accountant.email,
    note: "Fees and payroll",
  });

  // ── academic years ──
  const previousYear: SeedAcademicYear = {
    ...tenant(),
    name: `${yearStart - 1}-${yearStart}`,
    startDate: new Date(Date.UTC(yearStart - 1, 5, 1)),
    endDate: new Date(Date.UTC(yearStart, 4, 31)),
    isCurrent: false,
  };
  const currentYear: SeedAcademicYear = {
    ...tenant(),
    name: `${yearStart}-${yearStart + 1}`,
    startDate: new Date(Date.UTC(yearStart, 5, 1)),
    endDate: new Date(Date.UTC(yearStart + 1, 4, 31)),
    isCurrent: true,
  };
  const academicYears = [previousYear, currentYear];

  // ── subjects (Kenyan CBC learning areas) ──
  const subjectSeed: [string, string, string][] = [
    ["English", "ENG", "Listening, speaking, reading, and writing in English."],
    [
      "Kiswahili",
      "KIS",
      "Kusikiliza, kuzungumza, kusoma na kuandika Kiswahili.",
    ],
    [
      "Mathematics",
      "MATH",
      "Number work, measurement, geometry, and data handling.",
    ],
    [
      "Integrated Science",
      "SCI",
      "Science and technology in the CBC curriculum.",
    ],
    [
      "Social Studies",
      "SST",
      "Citizenship, geography, history, and Kenyan communities.",
    ],
    [
      "Religious Education",
      "RE",
      "CRE, IRE, and HRE lessons on values and faith.",
    ],
    [
      "Agriculture & Nutrition",
      "AGR",
      "Crop farming, livestock, and healthy living projects.",
    ],
    ["Creative Arts", "CA", "Music, art, craft, and performance."],
    [
      "Physical & Health Education",
      "PHE",
      "Sports, movement, and health education.",
    ],
    [
      "Pre-Technical Studies",
      "PTS",
      "Practical skills, drawing, and enterprise projects.",
    ],
    [
      "Computer Science",
      "CS",
      "Digital literacy, coding, and problem solving.",
    ],
    [
      "History & Citizenship",
      "HIST",
      "Kenyan history, governance, and citizenship.",
    ],
    [
      "Geography",
      "GEO",
      "Physical and human geography of Kenya and the world.",
    ],
    ["Physics", "PHY", "Senior school physics."],
    ["Chemistry", "CHEM", "Senior school chemistry."],
    ["Biology", "BIO", "Senior school biology."],
    [
      "Business Studies",
      "BST",
      "Enterprise, commerce, and financial literacy.",
    ],
  ];
  const subjects: SeedSubject[] = subjectSeed.map(
    ([name, code, description]) => ({
      ...tenant(),
      name,
      code,
      description,
    })
  );
  const sub = (code: string): Id => subjects.find((s) => s.code === code)!._id;
  const subjectsForGrade = (g: number): string[] =>
    g <= 3
      ? ["ENG", "KIS", "MATH", "SCI", "SST", "RE", "CA", "PHE"]
      : g <= 6
        ? ["ENG", "KIS", "MATH", "SCI", "SST", "RE", "AGR", "CA", "PHE"]
        : g <= 9
          ? [
              "ENG",
              "KIS",
              "MATH",
              "SCI",
              "SST",
              "RE",
              "AGR",
              "PTS",
              "CA",
              "PHE",
            ]
          : [
              "ENG",
              "KIS",
              "MATH",
              "PHY",
              "CHEM",
              "BIO",
              "HIST",
              "GEO",
              "CS",
              "PTS",
            ];
  const coreForGrade = (g: number): string[] =>
    g <= 9
      ? ["ENG", "KIS", "MATH", "SCI", "SST", "RE"]
      : ["ENG", "KIS", "MATH", "PHY", "CHEM", "BIO"];

  // ── teachers (30): 20 section teachers + 10 specialists ──
  const teacherSeed: [string, string, string, string[]][] = [
    [
      "Wanjiku",
      "Kamau",
      "B.Ed Mathematics (Kenyatta University)",
      ["MATH", "SCI"],
    ],
    [
      "Brian",
      "Ochieng",
      "B.A. English Literature (University of Nairobi)",
      ["ENG", "KIS"],
    ],
    [
      "Faith",
      "Wanjiru",
      "B.Ed Primary Education (Mount Kenya University)",
      ["ENG", "MATH"],
    ],
    ["Kelvin", "Mutua", "B.A. History (Moi University), B.Ed", ["SST", "HIST"]],
    [
      "Grace",
      "Wanjiku",
      "B.Ed Primary Education (Kenyatta University)",
      ["MATH", "SCI"],
    ],
    [
      "Dennis",
      "Kiprono",
      "B.Sc Mathematics (Egerton University)",
      ["MATH", "PHY"],
    ],
    [
      "Mercy",
      "Nyambura",
      "B.Ed Primary Education (University of Embu)",
      ["ENG", "SST"],
    ],
    [
      "Samuel",
      "Wekesa",
      "B.Sc Biology (Maseno University), B.Ed",
      ["BIO", "SCI"],
    ],
    [
      "Lilian",
      "Achieng",
      "B.A. Kiswahili (Kenyatta University)",
      ["KIS", "ENG"],
    ],
    ["Peter", "Mbugua", "B.Sc Physics (JKUAT)", ["PHY", "MATH"]],
    [
      "Esther",
      "Nyaboke",
      "B.A. Geography (University of Nairobi)",
      ["GEO", "SST"],
    ],
    [
      "Collins",
      "Kipchoge",
      "B.Sc Applied Mathematics (Dedan Kimathi University)",
      ["MATH", "CS"],
    ],
    ["Beatrice", "Wambui", "B.A. English (Kenyatta University)", ["ENG"]],
    [
      "Joseph",
      "Odhiambo",
      "B.Sc Chemistry (University of Nairobi)",
      ["CHEM", "SCI"],
    ],
    [
      "Sharon",
      "Atieno",
      "B.A. History and Citizenship (Maseno University)",
      ["HIST", "SST"],
    ],
    [
      "Moses",
      "Musyoka",
      "B.Sc Mathematics (South Eastern Kenya University)",
      ["MATH"],
    ],
    ["Purity", "Kilonzo", "B.Sc Biology (Kenyatta University)", ["BIO", "SCI"]],
    ["Daniel", "Kiprotich", "B.Sc Physics (Moi University)", ["PHY", "MATH"]],
    [
      "Joyce",
      "Wambui",
      "B.Ed English and Literature (University of Nairobi)",
      ["ENG", "KIS"],
    ],
    ["Victor", "Kariuki", "B.Sc Chemistry (JKUAT)", ["CHEM", "BIO"]],
    [
      "Winnie",
      "Chebet",
      "B.Ed Physical and Health Education (Kenyatta University)",
      ["PHE"],
    ],
    [
      "Elijah",
      "Wafula",
      "B.Ed Physical and Health Education (Kibabii University)",
      ["PHE"],
    ],
    ["Nancy", "Muthoni", "B.A. Fine Art (Kenyatta University)", ["CA"]],
    ["Geoffrey", "Njoroge", "B.Mus (Kenyatta University)", ["CA"]],
    [
      "Rose",
      "Shah",
      "B.Ed Early Childhood Education (University of Nairobi)",
      ["KIS", "ENG"],
    ],
    [
      "Michael",
      "Maina",
      "B.Sc Computer Science (Strathmore University)",
      ["CS", "PTS"],
    ],
    ["Ruth", "Wangari", "B.Sc Information Technology (JKUAT)", ["CS", "MATH"]],
    ["Paul", "Kiprono", "B.Ed Science (Kenyatta University)", ["SCI", "PHY"]],
    ["Judith", "Nafula", "B.Sc Biology (MMUST)", ["BIO", "AGR"]],
    [
      "Stephen",
      "Barasa",
      "B.Ed Special Needs Education (Kenyatta University)",
      ["ENG", "KIS"],
    ],
  ];
  const teachers: SeedTeacher[] = teacherSeed.map(
    ([firstName, lastName, qualification, codes], i) => {
      // Teacher #5 (Grace Wanjiku, Grade 3 · A) doubles as the documented demo teacher login.
      const email =
        i === 4
          ? "teacher@greenfield.example"
          : `${slug(firstName)}.${slug(lastName)}@greenfield.example`;
      const u = user(email, firstName, lastName);
      memberships.push({
        userId: u._id,
        role: "teacher",
        schoolId: mainSchoolId,
      });
      return {
        ...tenant(),
        userId: u._id,
        employeeId: `TCH-${String(i + 1).padStart(3, "0")}`,
        firstName,
        lastName,
        phone: `+254 7${String(10 + (i % 80))} ${String(100 + i).padStart(3, "0")} ${String(100 + ((i * 37) % 900)).padStart(3, "0")}`,
        dateOfBirth: new Date(
          Date.UTC(1972 + (i % 26), i % 12, 3 + (i % 25))
        ).toISOString(),
        address: `${20 + i} ${pick(STREETS, i)}, Nairobi`,
        qualification,
        subjectIds: codes.map(sub),
        joinedAt: new Date(Date.UTC(2010 + (i % 14), (i * 5) % 12, 15)),
      };
    }
  );

  // ── classes & sections: Grade 1-10, sections A and B ──
  const classes: SeedClass[] = [];
  const sections: SeedSection[] = [];
  for (let g = 1; g <= 10; g++) {
    const sectionA = teachers[(g - 1) * 2]!;
    const sectionB = teachers[(g - 1) * 2 + 1]!;
    const cls: SeedClass = {
      ...tenant(),
      academicYearId: currentYear._id,
      name: `Grade ${g}`,
      description:
        g <= 6
          ? "Primary school - CBC"
          : g <= 9
            ? "Junior school - CBC"
            : "Senior school - CBC pathway",
      classTeacherId: sectionA._id,
      subjectIds: subjectsForGrade(g).map(sub),
    };
    classes.push(cls);
    sections.push(
      {
        ...tenant(),
        classId: cls._id,
        name: "A",
        capacity: 30,
        teacherId: sectionA._id,
      },
      {
        ...tenant(),
        classId: cls._id,
        name: "B",
        capacity: 30,
        teacherId: sectionB._id,
      }
    );
  }
  const demoTeacher = teachers[4]!;
  logins.push({
    role: "Teacher",
    email: "teacher@greenfield.example",
    note: `${demoTeacher.firstName} ${demoTeacher.lastName} - class teacher of Grade 3, leads Grade 3 · A`,
  });

  // ── students, enrollments, parents ──
  const students: SeedStudent[] = [];
  const enrollments: SeedEnrollment[] = [];
  const studentSection = new Map<string, SeedSection>();
  const parents: SeedParent[] = [];
  const rollCount = new Map<string, number>();
  const perSection = Math.ceil(studentCount / sections.length);
  for (let i = 0; i < studentCount; i++) {
    const section =
      sections[Math.min(sections.length - 1, Math.floor(i / perSection))]!;
    const grade = classes.findIndex((c) => c._id.equals(section.classId)) + 1;
    const female = rnd() < 0.5;
    const firstName = female ? pick(FEMALE, i * 7 + 3) : pick(MALE, i * 11 + 5);
    const lastName = pick(LAST, i * 13 + Math.floor(i / 40));
    const student: SeedStudent = {
      ...tenant(),
      userId: null,
      admissionNumber: `GIS-${yearStart - Math.max(0, grade - 1)}-${String(i + 1).padStart(4, "0")}`,
      firstName,
      lastName,
      gender: female ? "female" : "male",
      phone:
        grade >= 7 && rnd() < 0.7
          ? `+254 7${String(30 + (i % 60))} ${String(100 + (i % 900)).padStart(3, "0")} ${String(100 + ((i * 23) % 900)).padStart(3, "0")}`
          : null,
      dateOfBirth: new Date(
        Date.UTC(
          yearStart - 5 - grade,
          Math.floor(rnd() * 12),
          1 + Math.floor(rnd() * 27)
        )
      ).toISOString(),
      address: `${100 + (i % 400)} ${pick(STREETS, i * 3)}, Nairobi`,
      parentIds: [],
    };
    students.push(student);
    studentSection.set(student._id.toString(), section);
    const roll = (rollCount.get(section._id.toString()) ?? 0) + 1;
    rollCount.set(section._id.toString(), roll);
    enrollments.push({
      ...tenant(),
      studentId: student._id,
      academicYearId: currentYear._id,
      sectionId: section._id,
      rollNumber: String(roll),
      status: "active",
      enrolledAt: currentYear.startDate,
      endedAt: null,
    });

    // Every 8th student shares a family with a student one section lower
    // (a sibling); everyone else gets their own parents.
    const sibling = i % 8 === 7 && i >= 25 ? students[i - 25] : undefined;
    if (sibling) {
      student.lastName = sibling.lastName;
      for (const pid of sibling.parentIds) {
        const p = parents.find((x) => x._id.equals(pid))!;
        p.childIds.push(student._id);
        student.parentIds.push(pid);
      }
      continue;
    }
    const twoParents = rnd() < 0.35;
    const family: SeedParent["relation"][] = twoParents
      ? ["mother", "father"]
      : [rnd() < 0.85 ? (rnd() < 0.6 ? "mother" : "father") : "guardian"];
    for (const relation of family) {
      const p: SeedParent = {
        ...tenant(),
        userId: null,
        firstName:
          relation === "mother"
            ? pick(FEMALE, i * 5 + 1)
            : pick(MALE, i * 3 + (relation === "guardian" ? 7 : 2)),
        lastName,
        relation,
        occupation: pick(OCCUPATIONS, i + parents.length),
        phone: `+254 7${String(40 + (parents.length % 50))} ${String(200 + (parents.length % 700)).padStart(3, "0")} ${String(100 + ((parents.length * 17) % 900)).padStart(3, "0")}`,
        address: student.address,
        childIds: [student._id],
      };
      parents.push(p);
      student.parentIds.push(p._id);
    }
  }

  // Sign-ins for one student and one parent (with two children).
  const demoStudent = students.find((s) => {
    const sec = studentSection.get(s._id.toString())!;
    return classes.find((c) => c._id.equals(sec.classId))?.name === "Grade 8";
  })!;
  const studentUser = user(
    "student@greenfield.example",
    demoStudent.firstName,
    demoStudent.lastName
  );
  demoStudent.userId = studentUser._id;
  memberships.push({
    userId: studentUser._id,
    role: "student",
    schoolId: mainSchoolId,
  });
  logins.push({
    role: "Student",
    email: studentUser.email,
    note: `${demoStudent.firstName} ${demoStudent.lastName}, Grade 8`,
  });
  const demoParent = parents.find((p) => p.childIds.length >= 2) ?? parents[0]!;
  const parentUser = user(
    "parent@greenfield.example",
    demoParent.firstName,
    demoParent.lastName
  );
  demoParent.userId = parentUser._id;
  memberships.push({
    userId: parentUser._id,
    role: "parent",
    schoolId: mainSchoolId,
  });
  logins.push({
    role: "Parent",
    email: parentUser.email,
    note: `${demoParent.firstName} ${demoParent.lastName}, parent of ${demoParent.childIds.length} children`,
  });

  // ── non-teaching staff ──
  const staffSeed: [string, string, string, string][] = [
    ["Nyaboke", "Achieng", "Office Manager", "Administration"],
    ["Patrick", "Kamau", "Senior Accountant", "Finance"],
    ["Wanjiku", "Njeri", "Librarian", "Library"],
    ["Brian", "Kiptoo", "Lab Assistant", "Science"],
    ["Mercy", "Wanjiru", "School Nurse", "Health"],
    ["Esther", "Muthoni", "Counsellor", "Student Welfare"],
    ["Dennis", "Omondi", "IT Support", "Technology"],
    ["Moses", "Wafula", "Driver", "Transport"],
    ["Samuel", "Murithi", "Security Officer", "Facilities"],
    ["Linet", "Wekesa", "Cook", "Catering"],
  ];
  const staffUser = user("staff@greenfield.example", "Wanjiku", "Njeri");
  memberships.push({
    userId: staffUser._id,
    role: "staff",
    schoolId: mainSchoolId,
  });
  const staff: SeedStaff[] = staffSeed.map(
    ([firstName, lastName, designation, department], i) => ({
      ...tenant(),
      // The accountant's and librarian's records are tied to their sign-ins.
      userId: i === 1 ? accountant._id : i === 2 ? staffUser._id : null,
      employeeId: `STF-${String(i + 1).padStart(3, "0")}`,
      firstName,
      lastName,
      designation,
      department,
      phone: `+254 7${String(20 + (i % 70))} ${String(200 + i).padStart(3, "0")} ${String(100 + ((i * 19) % 900)).padStart(3, "0")}`,
      dateOfBirth: new Date(Date.UTC(1975 + i * 2, i, 10 + i)).toISOString(),
      address: `${5 + i} ${pick(STREETS, i + 4)}, Nairobi`,
      joinedAt: new Date(Date.UTC(2012 + i, (i * 3) % 12, 1)),
    })
  );
  logins.push({
    role: "Staff",
    email: staffUser.email,
    note: "Wanjiku Njeri, Librarian",
  });

  // ── attendance: the last 20 weekdays + today (in progress) ──
  const schoolDays: Date[] = [];
  for (let back = 1; schoolDays.length < 20 && back < 60; back++) {
    const d = t(back);
    if (d < currentYear.startDate) break;
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) schoolDays.push(d);
  }
  const ability = students.map(() => rnd());
  const attendance: SeedAttendance[] = [];
  const statusFor = (studentIdx: number): AttendanceStatus => {
    const r = rnd() + (ability[studentIdx]! < 0.08 ? 0.06 : 0);
    if (r > 0.985) return "excused";
    if (r > 0.955) return "late";
    if (r > 0.925) return "absent";
    return "present";
  };
  const notes: Record<AttendanceStatus, string[]> = {
    present: [""],
    absent: ["", "Unwell", "Family emergency", ""],
    late: ["Matatu delayed", "Traffic on Thika Road", "Doctor's appointment"],
    excused: ["Medical leave", "Sports tournament", "Approved family leave"],
  };
  const mark = (day: Date, idx: number, markedBy: Id) => {
    const s = students[idx]!;
    const section = studentSection.get(s._id.toString())!;
    const status = statusFor(idx);
    attendance.push({
      ...tenant(),
      date: day,
      sectionId: section._id,
      classId: section.classId,
      academicYearId: currentYear._id,
      studentId: s._id,
      status,
      note: pick(notes[status], idx),
      markedById: markedBy,
    });
  };
  const teacherUserBySection = (section: SeedSection) =>
    teachers.find((x) => section.teacherId && x._id.equals(section.teacherId))
      ?.userId ?? admin._id;
  for (const day of schoolDays) {
    students.forEach((s, idx) =>
      mark(
        day,
        idx,
        teacherUserBySection(studentSection.get(s._id.toString())!)
      )
    );
  }
  // Today: 16 sections done, Grade 9 · A half done, the last three not taken
  // yet - so the attendance overview has something to finish during a demo.
  students.forEach((s, idx) => {
    const section = studentSection.get(s._id.toString())!;
    const sIdx = sections.indexOf(section);
    const roll = Number(enrollments[idx]!.rollNumber);
    if (sIdx < 16 || (sIdx === 16 && roll <= Math.ceil(perSection / 2))) {
      mark(today, idx, teacherUserBySection(section));
    }
  });

  const staffAttendance: SeedStaffAttendance[] = [];
  for (const day of [...schoolDays, today]) {
    const isToday = day.getTime() === today.getTime();
    teachers.forEach((tch, i) => {
      if (isToday && i >= 24) return; // a few still to mark today
      const r = rnd();
      staffAttendance.push({
        ...tenant(),
        date: day,
        teacherId: tch._id,
        staffId: null,
        status:
          r > 0.98
            ? "excused"
            : r > 0.95
              ? "late"
              : r > 0.93
                ? "absent"
                : "present",
        note: "",
        markedById: admin._id,
      });
    });
    staff.forEach((st) => {
      if (isToday) return;
      const r = rnd();
      staffAttendance.push({
        ...tenant(),
        date: day,
        teacherId: null,
        staffId: st._id,
        status: r > 0.97 ? "absent" : r > 0.94 ? "late" : "present",
        note: "",
        markedById: admin._id,
      });
    });
  }

  // ── exams & grades ──
  const midterm: SeedExam = {
    ...tenant(),
    academicYearId: currentYear._id,
    name: "Term 1 - Midterm Assessment",
    startDate: t(32),
    endDate: t(26),
    maxMarks: 100,
    subjectIds: [
      "ENG",
      "KIS",
      "MATH",
      "SCI",
      "SST",
      "RE",
      "PHY",
      "CHEM",
      "BIO",
    ].map(sub),
    classIds: classes.map((c) => c._id),
    description:
      "CBC assessment papers in core learning areas for every grade.",
  };
  const final: SeedExam = {
    ...tenant(),
    academicYearId: currentYear._id,
    name: "Term 1 - End-Term Assessment",
    // Upcoming: starts in 15 days, ends 9 days later (t(-n) is n days ahead).
    startDate: t(-15),
    endDate: t(-24),
    maxMarks: 100,
    subjectIds: subjects.map((s) => s._id),
    classIds: classes.map((c) => c._id),
    description: "End-of-term CBC assessment. Results shared with parents.",
  };
  const exams = [midterm, final];
  const grades: SeedGrade[] = [];
  students.forEach((s, idx) => {
    const section = studentSection.get(s._id.toString())!;
    const grade = classes.findIndex((c) => c._id.equals(section.classId)) + 1;
    for (const code of coreForGrade(grade)) {
      const base = 48 + ability[idx]! * 42;
      const marks = Math.max(
        18,
        Math.min(100, Math.round(base + (rnd() - 0.5) * 24))
      );
      const letter = kenyanGradeFor(marks);
      grades.push({
        ...tenant(),
        examId: midterm._id,
        studentId: s._id,
        subjectId: sub(code),
        sectionId: section._id,
        marksObtained: marks,
        maxMarks: 100,
        percentage: marks,
        letter,
        remark:
          marks >= 80
            ? "Exceeding Expectations"
            : marks >= 60
              ? "Meeting Expectations"
              : marks >= 40
                ? "Approaching Expectations"
                : "Below Expectations - needs support",
        enteredById: teacherUserBySection(section),
      });
    }
  });

  // ── remarks ──
  const remarkTemplates: [
    SeedRemark["type"],
    SeedRemark["visibility"],
    string,
  ][] = [
    [
      "academic",
      "parent",
      "Meeting Expectations in Mathematics this term. Keep practising multiplication tables at home.",
    ],
    [
      "behavior",
      "parent",
      "Very helpful in class and kind to classmates. A pleasure to teach.",
    ],
    [
      "attendance",
      "parent",
      "Arrived late several times this month. Please help with the morning routine.",
    ],
    [
      "academic",
      "parent",
      "Reading fluency in English and Kiswahili has improved since the start of term.",
    ],
    [
      "general",
      "public",
      "Represented the school at the zonal science and engineering fair.",
    ],
    [
      "behavior",
      "private",
      "Needed reminders to stay on task during group work. Monitoring.",
    ],
    [
      "academic",
      "parent",
      "Approaching Expectations in English. Extra reading support arranged on Tuesdays.",
    ],
    [
      "general",
      "parent",
      "Volunteered to organise the class library. Great initiative.",
    ],
  ];
  const remarks: SeedRemark[] = [];
  for (let k = 0; k < 90; k++) {
    const idx = Math.floor(rnd() * students.length);
    const s = students[idx]!;
    const section = studentSection.get(s._id.toString())!;
    const [type, visibility, body] = pick(remarkTemplates, k);
    remarks.push({
      ...tenant(),
      studentId: s._id,
      examId: type === "academic" && k % 2 === 0 ? midterm._id : null,
      sectionId: section._id,
      type,
      visibility,
      body,
      authorId: teacherUserBySection(section),
      authorRoleAtTime: "teacher",
    });
  }

  // ── fees ──
  const band = (g: number) => (g <= 6 ? 0 : g <= 9 ? 1 : 2);
  const feeBands: [string, number, number, number][] = [
    ["Primary monthly fees (Grades 1-6)", 12000, 1500, 1000],
    ["Junior school monthly fees (Grades 7-9)", 18000, 2500, 1500],
    ["Senior school monthly fees (Grade 10)", 25000, 3500, 2000],
  ];
  const feeStructures: SeedFeeStructure[] = feeBands.map(
    ([name, tuition, lab, activity]) => {
      const items = [
        { name: "Tuition", amount: tuition, description: "" },
        { name: "Lab & technology", amount: lab, description: "" },
        { name: "Activities & clubs", amount: activity, description: "" },
      ];
      return {
        ...tenant(),
        academicYearId: currentYear._id,
        name,
        classId: null,
        frequency: "monthly" as const,
        dueDayOfPeriod: 10,
        items,
        totalAmount: items.reduce((sum, it) => sum + it.amount, 0),
        description: "Billed monthly in Kenyan shillings, due on the 10th.",
      };
    }
  );
  const feeInvoices: SeedFeeInvoice[] = [];
  const feePayments: SeedFeePayment[] = [];
  const months: { year: number; month: number }[] = [];
  for (let back = 2; back >= 0; back--) {
    const d = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1)
    );
    if (d >= currentYear.startDate)
      months.push({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 });
  }
  let invoiceSeq = 0;
  let receiptSeq = 0;
  const methods = ["bank_transfer", "online", "cash", "cheque"] as const;
  months.forEach(({ year, month }, mIdx) => {
    const isCurrent = mIdx === months.length - 1;
    const isLast = mIdx === months.length - 2;
    const periodKey = `${year}-${String(month).padStart(2, "0")}`;
    const dueDate = new Date(Date.UTC(year, month - 1, 10));
    students.forEach((s, idx) => {
      const section = studentSection.get(s._id.toString())!;
      const grade = classes.findIndex((c) => c._id.equals(section.classId)) + 1;
      const structure = feeStructures[band(grade)]!;
      const r = rnd();
      const paidShare = isCurrent
        ? r < 0.45
          ? 1
          : r < 0.55
            ? 0.5
            : 0
        : isLast
          ? r < 0.85
            ? 1
            : r < 0.93
              ? 0.5
              : 0
          : r < 0.94
            ? 1
            : r < 0.98
              ? 0.5
              : 0;
      const total = structure.totalAmount;
      const paid = money(total * paidShare);
      const seq = ++invoiceSeq;
      const invoice: SeedFeeInvoice = {
        ...tenant(),
        studentId: s._id,
        academicYearId: currentYear._id,
        feeStructureId: structure._id,
        periodKey,
        invoiceNumber: `INV-${ym(year, month)}-${seq.toString(16).toUpperCase().padStart(6, "0")}`,
        paymentRef: `FL${seq.toString(36).toUpperCase().padStart(8, "0")}`,
        lines: structure.items.map((it) => ({
          name: it.name,
          amount: it.amount,
        })),
        totalAmount: total,
        amountPaid: paid,
        amountWaived: 0,
        dueDate,
        status: paid >= total ? "paid" : paid > 0 ? "partial" : "pending",
        notes: "",
        ...audit(accountant._id),
      };
      feeInvoices.push(invoice);
      if (paid > 0) {
        const lastDay = isCurrent ? Math.max(1, today.getUTCDate()) : 28;
        const day = 1 + Math.floor(rnd() * lastDay);
        const slot = new Date(
          Date.UTC(
            year,
            month - 1,
            Math.min(day, 28),
            9 + (idx % 7),
            (idx * 7) % 60
          )
        );
        // Never in the future: a payment "later today" is clamped to now.
        const receivedAt =
          slot > now ? new Date(now.getTime() - (idx % 50) * 60_000) : slot;
        const method = pick(methods, idx + mIdx);
        feePayments.push({
          ...tenant(),
          invoiceId: invoice._id,
          studentId: s._id,
          amount: paid,
          method,
          reference:
            method === "cash"
              ? ""
              : `${method === "cheque" ? "CHQ" : "TXN"}-${ym(year, month)}-${1000 + idx}`,
          receivedAt,
          receiptNumber: `RCT-${ym(year, month)}-${(++receiptSeq).toString(16).toUpperCase().padStart(6, "0")}`,
          receivedById: accountant._id,
          isWaiver: false,
          notes:
            paidShare < 1 ? "Part payment - balance agreed for next week." : "",
          createdAt: receivedAt,
          ...audit(accountant._id),
        });
      }
    });
  });

  // ── payroll ──
  const salaryStructures: SeedSalaryStructure[] = [
    {
      ...tenant(),
      name: "Teacher - Senior",
      baseAmount: 60000,
      components: [
        { name: "Housing allowance", amount: 15000, kind: "earning" },
        { name: "Transport allowance", amount: 5000, kind: "earning" },
        { name: "Income tax (PAYE)", amount: 8000, kind: "deduction" },
        { name: "Pension (NSSF)", amount: 3000, kind: "deduction" },
      ],
      description: "Teachers with 10+ years of service on the TSC-style scale.",
    },
    {
      ...tenant(),
      name: "Teacher - Standard",
      baseAmount: 45000,
      components: [
        { name: "Housing allowance", amount: 10000, kind: "earning" },
        { name: "Transport allowance", amount: 4000, kind: "earning" },
        { name: "Income tax (PAYE)", amount: 6000, kind: "deduction" },
        { name: "Pension (NSSF)", amount: 2000, kind: "deduction" },
      ],
      description: "",
    },
    {
      ...tenant(),
      name: "Support staff",
      baseAmount: 30000,
      components: [
        { name: "Transport allowance", amount: 3000, kind: "earning" },
        { name: "Income tax (PAYE)", amount: 2500, kind: "deduction" },
        { name: "Pension (NSSF)", amount: 1500, kind: "deduction" },
      ],
      description:
        "Administration, library, health, transport, and facilities.",
    },
  ];
  const salaryRecords: SeedSalaryRecord[] = [];
  let payslipSeq = 0;
  const payrollMonths =
    months.length > 0
      ? months
      : [{ year: today.getUTCFullYear(), month: today.getUTCMonth() + 1 }];
  payrollMonths.forEach(({ year, month }, mIdx) => {
    const paid = mIdx < payrollMonths.length - 1;
    const people: {
      teacherId: Id | null;
      staffId: Id | null;
      structure: SeedSalaryStructure;
    }[] = [
      ...teachers.map((tch) => ({
        teacherId: tch._id,
        staffId: null,
        structure:
          salaryStructures[
            tch.joinedAt.getUTCFullYear() <= yearStart - 10 ? 0 : 1
          ]!,
      })),
      ...staff.map((st) => ({
        teacherId: null,
        staffId: st._id,
        structure: salaryStructures[2]!,
      })),
    ];
    for (const person of people) {
      const earnings = person.structure.components
        .filter((c) => c.kind === "earning")
        .reduce((sum, c) => sum + c.amount, 0);
      const deductions = person.structure.components
        .filter((c) => c.kind === "deduction")
        .reduce((sum, c) => sum + c.amount, 0);
      salaryRecords.push({
        ...tenant(),
        teacherId: person.teacherId,
        staffId: person.staffId,
        structureId: person.structure._id,
        year,
        month,
        baseAmount: person.structure.baseAmount,
        earnings,
        deductions,
        netAmount: person.structure.baseAmount + earnings - deductions,
        components: person.structure.components.map((c) => ({ ...c })),
        payslipNumber: `PAY-${ym(year, month)}-${(++payslipSeq).toString(16).toUpperCase().padStart(6, "0")}`,
        status: paid ? "paid" : "pending",
        paidAt: paid ? new Date(Date.UTC(year, month - 1, 28, 10)) : null,
        paymentReference: paid ? `SAL-${ym(year, month)}-${payslipSeq}` : "",
        paymentMethod: paid ? "bank_transfer" : null,
        notes: "",
        ...audit(accountant._id),
      });
    }
  });

  // ── notifications ──
  const notifications: SeedNotification[] = [
    ...[riverside, lakeside].map((s, i) => ({
      _id: new Types.ObjectId(),
      schoolId: null,
      userId: superAdmin._id,
      type: "school.signup" as const,
      title: `New school application: ${s.name}`,
      body: `${s.name} (${s.type}) applied and is waiting for approval.`,
      link: "/platform/approvals",
      readAt: null,
      createdAt: t(i === 0 ? 3 : 1),
    })),
    {
      _id: new Types.ObjectId(),
      schoolId: mainSchoolId,
      userId: admin._id,
      type: "school.approved",
      title: `${DEMO_SCHOOL_NAME} is approved`,
      body: "Welcome to fluxlearn. Your school is live.",
      link: "/app",
      readAt: t(149),
      createdAt: t(150),
    },
    {
      _id: new Types.ObjectId(),
      schoolId: mainSchoolId,
      userId: admin._id,
      type: "system",
      title: "Term 1 end-term assessment starts soon",
      body: "Publish the timetable and remind teachers to complete CBC assessment entries.",
      link: "/app/exams",
      readAt: null,
      createdAt: t(2),
    },
    {
      _id: new Types.ObjectId(),
      schoolId: mainSchoolId,
      userId: admin._id,
      type: "system",
      title: "Fee collection this month",
      body: "Fewer than half of this month's invoices are paid. Send a reminder to families.",
      link: "/app/fees",
      readAt: null,
      createdAt: t(0),
    },
  ];

  // ── a little audit history so the log is not empty ──
  const auditLogs: SeedAuditLog[] = [
    {
      schoolId: null,
      actorId: superAdmin._id,
      actorRoleAtTime: "super_admin",
      action: "school.approve",
      resource: "school",
      resourceId: mainSchoolId,
      before: null,
      after: { status: "active" },
      metadata: { source: "demo-seed" },
      createdAt: t(150),
    },
    {
      schoolId: null,
      actorId: superAdmin._id,
      actorRoleAtTime: "super_admin",
      action: "school.suspend",
      resource: "school",
      resourceId: hilltop._id,
      before: null,
      after: { status: "suspended", reason: hilltop.suspendedReason },
      metadata: { source: "demo-seed" },
      createdAt: t(9),
    },
    ...(
      [
        [
          140,
          "academic_year.create",
          "academic_year",
          currentYear._id,
          { name: currentYear.name },
        ],
        [138, "class.create", "class", classes[0]!._id, { name: "Grade 1" }],
        [
          135,
          "teacher.create",
          "teacher",
          teachers[0]!._id,
          { employeeId: "TCH-001" },
        ],
        [
          130,
          "student.create",
          "student",
          students[0]!._id,
          { admissionNumber: students[0]!.admissionNumber },
        ],
        [
          1,
          "attendance.mark",
          "attendance_record",
          null,
          { sectionId: sections[0]!._id.toString(), count: perSection },
        ],
        [
          0,
          "fee.collect",
          "fee_payment",
          feePayments.at(-1)?._id ?? null,
          { amount: feePayments.at(-1)?.amount ?? 0 },
        ],
      ] as [number, string, string, Id | null, Record<string, unknown>][]
    ).map(([days, action, resource, resourceId, after]) => ({
      schoolId: mainSchoolId,
      actorId: action === "fee.collect" ? accountant._id : admin._id,
      actorRoleAtTime: action === "fee.collect" ? "accountant" : "school_admin",
      action,
      resource,
      resourceId,
      before: null,
      after,
      metadata: { source: "demo-seed" },
      createdAt: t(days),
    })),
  ];

  return {
    users,
    memberships,
    schools,
    mainSchoolId,
    approvedSchoolIds: schools
      .filter((s) => s.status !== "pending_approval")
      .map((s) => s._id),
    academicYears,
    subjects,
    classes,
    sections,
    teachers,
    students,
    parents,
    staff,
    enrollments,
    attendance,
    staffAttendance,
    exams,
    grades,
    remarks,
    feeStructures,
    feeInvoices,
    feePayments,
    salaryStructures,
    salaryRecords,
    notifications,
    auditLogs,
    logins,
  };
}
