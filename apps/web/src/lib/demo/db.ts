// The demo school: one in-memory tenant whose documents have exactly the shape
// the API stores and returns (24-hex ObjectIds, ISO dates, soft-delete and
// audit fields). Every list, count, roster and form in demo mode reads and
// writes this, so the numbers on each page agree with each other.

export interface BaseDoc {
  _id: string;
  schoolId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
}

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface AcademicYearDoc extends BaseDoc {
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}
export interface SubjectDoc extends BaseDoc {
  name: string;
  code: string;
  description: string;
}
export interface ClassDoc extends BaseDoc {
  academicYearId: string;
  name: string;
  description: string;
  classTeacherId: string | null;
  subjectIds: string[];
}
export interface SectionDoc extends BaseDoc {
  classId: string;
  name: string;
  capacity: number;
  teacherId: string | null;
}
interface PiiFields {
  phone: string | null;
  dateOfBirth: string | null;
  address: string | null;
}
export interface TeacherDoc extends BaseDoc, PiiFields {
  userId: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  qualification: string;
  subjectIds: string[];
  joinedAt: string | null;
}
export interface StudentDoc extends BaseDoc, PiiFields {
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "unspecified";
  parentIds: string[];
}
export interface ParentDoc extends BaseDoc {
  userId: string | null;
  firstName: string;
  lastName: string;
  relation: "father" | "mother" | "guardian" | "other";
  occupation: string;
  phone: string | null;
  address: string | null;
  childIds: string[];
}
export interface StaffDoc extends BaseDoc, PiiFields {
  userId: string | null;
  employeeId: string;
  firstName: string;
  lastName: string;
  designation: string;
  department: string;
  joinedAt: string | null;
}
export interface EnrollmentDoc extends BaseDoc {
  studentId: string;
  academicYearId: string;
  sectionId: string;
  rollNumber: string | null;
  status: "active" | "transferred" | "graduated" | "withdrawn";
  enrolledAt: string;
  endedAt: string | null;
}
export interface AttendanceDoc extends BaseDoc {
  date: string;
  sectionId: string;
  classId: string;
  academicYearId: string;
  studentId: string;
  status: AttendanceStatus;
  note: string;
  markedById: string;
}
export interface StaffAttendanceDoc extends BaseDoc {
  date: string;
  teacherId: string | null;
  staffId: string | null;
  status: AttendanceStatus;
  note: string;
}
export interface ExamDoc extends BaseDoc {
  academicYearId: string;
  name: string;
  startDate: string;
  endDate: string;
  maxMarks: number;
  subjectIds: string[];
  classIds: string[];
  description: string;
}
export interface GradeDoc extends BaseDoc {
  examId: string;
  studentId: string;
  subjectId: string;
  sectionId: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  letter: string;
  remark: string;
}
export interface RemarkDoc extends BaseDoc {
  studentId: string;
  authorId: string;
  type: "behavior" | "academic" | "attendance" | "general";
  visibility: "private" | "parent" | "public";
  body: string;
  examId: string | null;
  sectionId: string | null;
}

export interface DemoDb {
  academicYears: AcademicYearDoc[];
  subjects: SubjectDoc[];
  classes: ClassDoc[];
  sections: SectionDoc[];
  teachers: TeacherDoc[];
  students: StudentDoc[];
  parents: ParentDoc[];
  staff: StaffDoc[];
  enrollments: EnrollmentDoc[];
  attendance: AttendanceDoc[];
  staffAttendance: StaffAttendanceDoc[];
  exams: ExamDoc[];
  grades: GradeDoc[];
  remarks: RemarkDoc[];
  /** Emails already taken by sign-in accounts (teachers, staff, parents). */
  emails: Set<string>;
  nextId: number;
}

export const DEMO_SCHOOL_ID = "6d656d6f7363686f6f6c3031";
export const DEMO_ACTOR_ID = "6d656d6f61646d696e303031";

// Deterministic 24-hex ids: 2-hex collection tag + 22-hex counter.
export function oid(tag: number, n: number): string {
  return tag.toString(16).padStart(2, "0") + n.toString(16).padStart(22, "0");
}

export function startOfDayIso(d: Date | string): string {
  const x = typeof d === "string" ? new Date(d) : new Date(d.getTime());
  x.setUTCHours(0, 0, 0, 0);
  return x.toISOString();
}

export function letterFor(percentage: number): string {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B";
  if (percentage >= 60) return "C";
  if (percentage >= 50) return "D";
  if (percentage >= 40) return "E";
  return "F";
}

const FIRST = [
  "Amina",
  "Leo",
  "Sofia",
  "Hassan",
  "Priya",
  "James",
  "Mina",
  "Omar",
  "Chloe",
  "Daniel",
  "Fatima",
  "Ethan",
  "Ayesha",
  "Lucas",
  "Zara",
  "Noah",
  "Isabella",
  "Yusuf",
  "Mei",
  "Arjun",
  "Hannah",
  "Kofi",
  "Lina",
  "Mateo",
  "Nadia",
  "Samuel",
  "Tara",
  "Rafael",
  "Ines",
  "Ibrahim",
];
const LAST = [
  "Rahman",
  "Carter",
  "Nguyen",
  "Okoye",
  "Shah",
  "Ali",
  "Khan",
  "Garcia",
  "Mensah",
  "Patel",
  "Kim",
  "Haddad",
  "Silva",
  "Tanaka",
  "Osei",
  "Hossain",
  "Moreno",
  "Ahmed",
  "Novak",
  "Begum",
];

function daysAgoIso(today: Date, days: number): string {
  const d = new Date(today.getTime());
  d.setUTCDate(d.getUTCDate() - days);
  return startOfDayIso(d);
}

// Weekdays only, most recent first, excluding today.
function pastSchoolDays(today: Date, count: number): string[] {
  const out: string[] = [];
  for (let back = 1; out.length < count && back < 30; back++) {
    const d = new Date(today.getTime());
    d.setUTCDate(d.getUTCDate() - back);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(startOfDayIso(d));
  }
  return out;
}

export function seedDemoDb(now = new Date()): DemoDb {
  const created = new Date(now.getTime() - 120 * 86_400_000).toISOString();
  const base = (id: string): BaseDoc => ({
    _id: id,
    schoolId: DEMO_SCHOOL_ID,
    createdAt: created,
    updatedAt: created,
    createdBy: DEMO_ACTOR_ID,
    updatedBy: DEMO_ACTOR_ID,
    deletedAt: null,
  });
  const today = new Date(startOfDayIso(now));
  const year =
    today.getUTCMonth() >= 5
      ? today.getUTCFullYear()
      : today.getUTCFullYear() - 1;

  const academicYears: AcademicYearDoc[] = [
    {
      ...base(oid(0xa1, 1)),
      name: `${year - 1}-${year}`,
      startDate: new Date(Date.UTC(year - 1, 5, 1)).toISOString(),
      endDate: new Date(Date.UTC(year, 4, 31)).toISOString(),
      isCurrent: false,
    },
    {
      ...base(oid(0xa1, 2)),
      name: `${year}-${year + 1}`,
      startDate: new Date(Date.UTC(year, 5, 1)).toISOString(),
      endDate: new Date(Date.UTC(year + 1, 4, 31)).toISOString(),
      isCurrent: true,
    },
  ];
  const yearId = academicYears[1]!._id;

  const subjectSeed: [string, string, string][] = [
    ["Mathematics", "MATH", "Number, algebra, geometry, and data."],
    ["English", "ENG", "Reading, writing, and speaking."],
    ["Science", "SCI", "Physics, chemistry, and biology."],
    ["Social Studies", "SOC", "History, geography, and civics."],
    ["Computer Science", "CS", "Programming and digital literacy."],
    ["Art", "ART", ""],
    ["Physical Education", "PE", ""],
  ];
  const subjects: SubjectDoc[] = subjectSeed.map(
    ([name, code, description], i) => ({
      ...base(oid(0xb1, i + 1)),
      name,
      code,
      description,
    })
  );
  const sub = (code: string) => subjects.find((s) => s.code === code)!._id;

  const teacherSeed: [string, string, string, string[]][] = [
    ["Farida", "Begum", "M.Sc Mathematics, B.Ed", ["MATH"]],
    ["Daniel", "Osei", "M.A. English Literature", ["ENG"]],
    ["Mei", "Tanaka", "M.Sc Physics", ["SCI"]],
    ["Rafael", "Moreno", "B.A. History, B.Ed", ["SOC"]],
    ["Ayesha", "Patel", "B.Sc Computer Science", ["CS", "MATH"]],
    ["Kofi", "Mensah", "B.F.A.", ["ART"]],
    ["Ines", "Silva", "B.P.Ed", ["PE"]],
    ["Samuel", "Kim", "M.Sc Chemistry", ["SCI"]],
  ];
  const teachers: TeacherDoc[] = teacherSeed.map(
    ([firstName, lastName, qualification, codes], i) => ({
      ...base(oid(0xc1, i + 1)),
      userId: oid(0xc9, i + 1),
      employeeId: `TCH-${String(i + 1).padStart(3, "0")}`,
      firstName,
      lastName,
      phone: `+1 555 02${String(10 + i).padStart(2, "0")}`,
      dateOfBirth: new Date(Date.UTC(1978 + i, i % 12, 5 + i)).toISOString(),
      address: `${20 + i} Maple Avenue, Springfield`,
      qualification,
      subjectIds: codes.map(sub),
      joinedAt: new Date(Date.UTC(2015 + (i % 8), 7, 15)).toISOString(),
    })
  );
  const emails = new Set(
    teachers.map((t) =>
      `${t.firstName}.${t.lastName}@greenfield.demo`.toLowerCase()
    )
  );

  const classSeed: [string, string, number | null, string[]][] = [
    [
      "Grade 6",
      "Middle school entry year",
      3,
      ["MATH", "ENG", "SCI", "SOC", "ART", "PE"],
    ],
    ["Grade 7", "", null, ["MATH", "ENG", "SCI", "SOC", "CS", "PE"]],
    ["Grade 8", "", 1, ["MATH", "ENG", "SCI", "SOC", "CS", "PE"]],
    [
      "Grade 9",
      "Upper school homeroom",
      0,
      ["MATH", "ENG", "SCI", "SOC", "CS"],
    ],
  ];
  const classes: ClassDoc[] = classSeed.map(
    ([name, description, teacherIdx, codes], i) => ({
      ...base(oid(0xd1, i + 1)),
      academicYearId: yearId,
      name,
      description,
      classTeacherId: teacherIdx === null ? null : teachers[teacherIdx]!._id,
      subjectIds: codes.map(sub),
    })
  );

  // Section teacher by index into `teachers` (null = unassigned).
  const sectionTeachers: (number | null)[] = [4, 6, null, 7, 2, null, 1, 5];
  const sections: SectionDoc[] = [];
  classes.forEach((cls, ci) => {
    ["A", "B"].forEach((name, si) => {
      const n = ci * 2 + si;
      const t = sectionTeachers[n] ?? null;
      sections.push({
        ...base(oid(0xe1, n + 1)),
        classId: cls._id,
        name,
        // Grade 9 B is small, so the "full section" rule is easy to try.
        capacity: ci === 3 && si === 1 ? 7 : 30,
        teacherId: t === null ? null : teachers[t]!._id,
      });
    });
  });

  // Six students per section, plus three new admissions not yet placed.
  const students: StudentDoc[] = [];
  const enrollments: EnrollmentDoc[] = [];
  const perSection = 6;
  const total = sections.length * perSection + 3;
  for (let i = 0; i < total; i++) {
    const first = FIRST[i % FIRST.length]!;
    const last = LAST[(i * 7) % LAST.length]!;
    const gradeAge = 11 + Math.floor(i / (perSection * 2));
    const student: StudentDoc = {
      ...base(oid(0xf1, i + 1)),
      admissionNumber: `GF-${year}-${String(i + 1).padStart(3, "0")}`,
      firstName: first,
      lastName: last,
      gender: i % 2 === 0 ? "female" : "male",
      phone: i % 5 === 2 ? null : `+1 555 03${String(i).padStart(2, "0")}`,
      dateOfBirth: new Date(
        Date.UTC(year - gradeAge, (i * 3) % 12, 1 + (i % 27))
      ).toISOString(),
      address: i % 4 === 3 ? null : `${100 + i} Lake Road, Springfield`,
      parentIds: [],
    };
    students.push(student);
    const section = sections[Math.floor(i / perSection)];
    if (section) {
      enrollments.push({
        ...base(oid(0xf2, i + 1)),
        studentId: student._id,
        academicYearId: yearId,
        sectionId: section._id,
        rollNumber: String((i % perSection) + 1),
        status: "active",

        enrolledAt: academicYears[1]!.startDate,
        endedAt: null,
      });
    }
  }

  // Parents for the first 20 students; the 9th parent has two children.
  const relations: ParentDoc["relation"][] = ["mother", "father", "guardian"];
  const occupations = [
    "Nurse",
    "Engineer",
    "Teacher",
    "Pharmacist",
    "Shop owner",
    "Accountant",
  ];
  const parents: ParentDoc[] = [];
  for (let i = 0; i < 20; i++) {
    const child = students[i]!;
    const kids = i === 8 ? [child._id, students[30]!._id] : [child._id];
    const parent: ParentDoc = {
      ...base(oid(0x91, i + 1)),
      userId: i % 3 === 0 ? oid(0x99, i + 1) : null,
      firstName: FIRST[(i + 11) % FIRST.length]!,
      lastName: child.lastName,
      relation: relations[i % relations.length]!,
      occupation: occupations[i % occupations.length]!,
      phone: `+1 555 04${String(i).padStart(2, "0")}`,
      address: child.address,
      childIds: kids,
    };
    parents.push(parent);
    for (const k of kids)
      students.find((s) => s._id === k)!.parentIds.push(parent._id);
  }

  const staffSeed: [string, string, string, string][] = [
    ["Nadia", "Haddad", "Office Manager", "Administration"],
    ["Ibrahim", "Ahmed", "Accountant", "Finance"],
    ["Hannah", "Novak", "Librarian", "Library"],
    ["Mateo", "Garcia", "Driver", "Transport"],
    ["Lina", "Hossain", "School Nurse", "Health"],
  ];
  const staff: StaffDoc[] = staffSeed.map(
    ([firstName, lastName, designation, department], i) => ({
      ...base(oid(0x81, i + 1)),
      userId: i < 2 ? oid(0x89, i + 1) : null,
      employeeId: `STF-${String(i + 1).padStart(3, "0")}`,
      firstName,
      lastName,
      designation,
      department,
      phone: `+1 555 05${String(i).padStart(2, "0")}`,
      dateOfBirth: new Date(Date.UTC(1980 + i * 2, i, 10)).toISOString(),
      address: `${5 + i} Elm Street, Springfield`,
      joinedAt: new Date(Date.UTC(2018 + i, 0, 10)).toISOString(),
    })
  );

  // Attendance: the last five school days are complete; today, Grades 6-7
  // are done, Grade 8 A is half done, the rest are still to take.
  const attendance: AttendanceDoc[] = [];
  let attN = 0;
  const pattern = (studentIdx: number, dayIdx: number): AttendanceStatus => {
    const k = (studentIdx * 31 + dayIdx * 17) % 23;
    if (k === 0) return "absent";
    if (k === 1) return "late";
    if (k === 2 && dayIdx % 2 === 0) return "excused";
    return "present";
  };
  const record = (date: string, e: EnrollmentDoc, status: AttendanceStatus) => {
    const section = sections.find((s) => s._id === e.sectionId)!;
    attendance.push({
      ...base(oid(0x71, ++attN)),
      date,
      sectionId: e.sectionId,
      classId: section.classId,
      academicYearId: e.academicYearId,
      studentId: e.studentId,
      status,
      note:
        status === "late"
          ? "Bus delayed"
          : status === "excused"
            ? "Medical appointment"
            : "",
      markedById: DEMO_ACTOR_ID,
    });
  };
  pastSchoolDays(today, 5).forEach((date, dayIdx) => {
    enrollments.forEach((e, idx) => record(date, e, pattern(idx, dayIdx + 1)));
  });
  const todayIso = today.toISOString();
  enrollments.forEach((e, idx) => {
    const sectionIdx = sections.findIndex((s) => s._id === e.sectionId);
    if (sectionIdx < 4 || (sectionIdx === 4 && idx % perSection < 3)) {
      record(todayIso, e, pattern(idx, 0));
    }
  });

  const exams: ExamDoc[] = [
    {
      ...base(oid(0x61, 1)),
      academicYearId: yearId,
      name: "Term 1 - Midterm",
      startDate: daysAgoIso(today, 30),
      endDate: daysAgoIso(today, 25),
      maxMarks: 100,
      subjectIds: [sub("MATH"), sub("ENG"), sub("SCI")],
      classIds: classes.map((c) => c._id),
      description: "Written papers in core subjects.",
    },
    {
      ...base(oid(0x61, 2)),
      academicYearId: yearId,
      name: "Term 1 - Final",
      startDate: daysAgoIso(today, -20),
      endDate: daysAgoIso(today, -12),
      maxMarks: 100,
      subjectIds: subjects.map((s) => s._id),
      classIds: classes.map((c) => c._id),
      description: "",
    },
  ];

  // Midterm mathematics marks for Grade 9 A.
  const grades: GradeDoc[] = [];
  const g9a = sections[6]!;
  enrollments
    .filter((e) => e.sectionId === g9a._id)
    .forEach((e, i) => {
      const marks = [92, 78, 85, 64, 71, 55][i] ?? 78;
      grades.push({
        ...base(oid(0x51, i + 1)),
        examId: exams[0]!._id,
        studentId: e.studentId,
        subjectId: sub("MATH"),
        sectionId: g9a._id,
        marksObtained: marks,
        maxMarks: 100,
        percentage: marks,
        letter: letterFor(marks),
        remark: marks >= 85 ? "Excellent work" : "",
      });
    });

  const remarks: RemarkDoc[] = [
    {
      ...base(oid(0x41, 1)),
      studentId: students[0]!._id,
      authorId: DEMO_ACTOR_ID,
      type: "academic",
      visibility: "parent",
      body: "Strong progress in mathematics this term. Keep up the practice at home.",
      examId: null,
      sectionId: sections[0]!._id,
    },
    {
      ...base(oid(0x41, 2)),
      studentId: students[1]!._id,
      authorId: DEMO_ACTOR_ID,
      type: "behavior",
      visibility: "private",
      body: "Helped a new classmate settle in during the first week.",
      examId: null,
      sectionId: sections[0]!._id,
    },
  ];

  return {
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
    staffAttendance: [],
    exams,
    grades,
    remarks,
    emails,
    nextId: 1,
  };
}
