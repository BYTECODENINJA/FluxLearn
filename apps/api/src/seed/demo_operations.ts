// Demo data for the modules - timetable, leave, admissions, library
// transport, hostel - built from the core demo school so every record points
// at real classes, teachers and students. Deterministic (fixed PRNG seed).

import { Types } from "mongoose";
import type { DemoDataset } from "./demo_school.js";

type Id = Types.ObjectId;
type Doc = Record<string, unknown> & { _id: Id; schoolId: Id };

export interface OperationsDataset {
  timetableSlots: Doc[];
  leaveRequests: Doc[];
  admissions: Doc[];
  libraryBooks: Doc[];
  libraryLoans: Doc[];
  transportRoutes: Doc[];
  transportAssignments: Doc[];
  hostelRooms: Doc[];
  hostelAllocations: Doc[];
}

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

const PERIODS: [string, string][] = [
  ["08:00", "08:45"],
  ["08:50", "09:35"],
  ["09:40", "10:25"],
  ["10:45", "11:30"], // after morning break
  ["11:35", "12:20"],
  ["13:10", "13:55"], // after lunch
];

const BOOKS: [string, string, string][] = [
  ["The River and the Source", "Margaret A. Ogola", "Fiction"],
  ["Coming to Birth", "Marjorie Oludhe Macgoye", "Fiction"],
  ["Weep Not, Child", "Ngũgĩ wa Thiong'o", "Fiction"],
  ["A Grain of Wheat", "Ngũgĩ wa Thiong'o", "Fiction"],
  ["Petals of Blood", "Ngũgĩ wa Thiong'o", "Fiction"],
  ["The River Between", "Ngũgĩ wa Thiong'o", "Fiction"],
  ["Things Fall Apart", "Chinua Achebe", "Fiction"],
  ["The Concubine", "Elechi Amadi", "Fiction"],
  ["The Joys of Motherhood", "Buchi Emecheta", "Fiction"],
  ["So Long a Letter", "Mariama Bâ", "Fiction"],
  ["The African Child", "Camara Laye", "Fiction"],
  ["Mine Boy", "Peter Abrahams", "Fiction"],
  ["Kill Me Quick", "Meja Mwangi", "Fiction"],
  ["Going Down River Road", "Meja Mwangi", "Fiction"],
  ["Kidagaa Kimemwozea", "Ken Walibora", "Fiction"],
  ["Chozi La Heri", "Assumpta K. Matei", "Fiction"],
  ["Secondary Biology Form 2", "Kenya Literature Bureau", "Science"],
  ["Secondary Chemistry Form 3", "Kenya Literature Bureau", "Science"],
  ["Secondary Physics Form 4", "Kenya Literature Bureau", "Science"],
  [
    "Primary Science Learner's Book Grade 6",
    "Kenya Literature Bureau",
    "Science",
  ],
  [
    "Primary Mathematics Learner's Book Grade 5",
    "Kenya Literature Bureau",
    "Mathematics",
  ],
  ["Secondary Mathematics Form 2", "Kenya Literature Bureau", "Mathematics"],
  ["CBC Mathematics Learner's Book Grade 9", "KICD", "Mathematics"],
  [
    "Kamusi ya Kiswahili Sanifu",
    "Oxford University Press East Africa",
    "Reference",
  ],
  ["Kamusi ya Methali za Kiswahili", "Longhorn Publishers", "Reference"],
  ["Kenya School Atlas", "Macmillan Kenya", "Reference"],
  ["Facing Mount Kenya", "Jomo Kenyatta", "History"],
  ["Unbowed: One Woman's Story", "Wangari Maathai", "History"],
  ["Computer Studies Form 2", "Kenya Literature Bureau", "Computing"],
  ["Poems from East Africa", "David Cook & David Rubadiri", "Poetry"],
];

const ROUTES: {
  name: string;
  vehicle: string;
  driver: string;
  stops: [string, string][];
}[] = [
  {
    name: "Kasarani route",
    vehicle: "KDA 101A",
    driver: "Peter Kamau",
    stops: [
      ["Kasarani", "06:40"],
      ["Roysambu", "06:50"],
      ["Pangani", "07:05"],
      ["Ngara", "07:15"],
    ],
  },
  {
    name: "Westlands route",
    vehicle: "KDB 202B",
    driver: "Mary Wanjiku",
    stops: [
      ["Kangemi", "06:45"],
      ["Westlands", "07:00"],
      ["Parklands", "07:10"],
      ["Chiromo", "07:20"],
    ],
  },
  {
    name: "Ngong Road route",
    vehicle: "KDC 303C",
    driver: "Samuel Otieno",
    stops: [
      ["Dagoretti Corner", "06:40"],
      ["Kenyatta Market", "06:55"],
      ["Hurlingham", "07:05"],
      ["Kilimani", "07:15"],
    ],
  },
  {
    name: "Mombasa Road route",
    vehicle: "KDD 404D",
    driver: "Agnes Wambui",
    stops: [
      ["Mlolongo", "06:35"],
      ["Syokimau", "06:45"],
      ["South B", "06:55"],
      ["Nyayo Stadium", "07:05"],
    ],
  },
];

export function buildOperationsData(
  data: DemoDataset,
  now = new Date()
): OperationsDataset {
  const rnd = prng(20261101);
  const schoolId = data.mainSchoolId;
  const adminId = data.memberships.find(
    (m) => m.role === "school_admin" && m.schoolId?.equals(schoolId)
  )!.userId;
  const base = (): {
    _id: Id;
    schoolId: Id;
    createdBy: Id;
    updatedBy: Id;
    deletedAt: null;
  } => ({
    _id: new Types.ObjectId(),
    schoolId,
    createdBy: adminId,
    updatedBy: adminId,
    deletedAt: null,
  });
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const day = (offset: number) =>
    new Date(today.getTime() + offset * 86_400_000);
  const currentYear = data.academicYears.find((y) => y.isCurrent)!;
  const classesThisYear = data.classes.filter((c) =>
    c.academicYearId.equals(currentYear._id)
  );
  const classById = new Map(classesThisYear.map((c) => [c._id.toString(), c]));
  const className = (classId: Id) =>
    classById.get(classId.toString())?.name ?? "";
  const gradeNo = (classId: Id) =>
    Number(className(classId).replace(/\D/gu, "")) || 0;
  const sectionOf = new Map(
    data.enrollments
      .filter((e) => e.status === "active")
      .map((e) => [e.studentId.toString(), e.sectionId])
  );
  const sectionById = new Map(data.sections.map((s) => [s._id.toString(), s]));
  const gradeOfStudent = (studentId: Id) => {
    const sec = sectionOf.get(studentId.toString());
    const s = sec ? sectionById.get(sec.toString()) : undefined;
    return s ? gradeNo(s.classId) : 0;
  };

  // ── timetable: 6 periods * Mon-Fri for every section this year ──
  const busy = new Set<string>();
  const timetableSlots: Doc[] = [];
  for (const section of data.sections) {
    const cls = classById.get(section.classId.toString());
    if (!cls || cls.subjectIds.length === 0) continue;
    for (let dow = 1; dow <= 5; dow++) {
      PERIODS.forEach(([startTime, endTime], i) => {
        const period = i + 1;
        const subjectId =
          cls.subjectIds[
            (dow * 3 + period + Number(section.name.charCodeAt(0))) %
              cls.subjectIds.length
          ]!;
        const candidates = data.teachers.filter((t) =>
          t.subjectIds.some((s) => s.equals(subjectId))
        );
        // Prefer the section's own teacher when they teach the subject.
        candidates.sort(
          (a, b) =>
            Number(b._id.equals(section.teacherId ?? a._id)) -
            Number(a._id.equals(section.teacherId ?? b._id))
        );
        const free = (t: { _id: Id }) =>
          !busy.has(`${t._id.toString()}-${dow}-${period}`);
        // Subject specialist first, then the section's own teacher, then
        // anyone free that period (cover lessons happen).
        const teacher =
          candidates.find(free) ??
          data.teachers.find(
            (t) => section.teacherId?.equals(t._id) && free(t)
          ) ??
          data.teachers.find(free);
        if (teacher) busy.add(`${teacher._id.toString()}-${dow}-${period}`);
        timetableSlots.push({
          ...base(),
          academicYearId: currentYear._id,
          sectionId: section._id,
          dayOfWeek: dow,
          period,
          startTime,
          endTime,
          subjectId,
          teacherId: teacher?._id ?? null,
          room: `${className(section.classId).replace("Grade ", "R")}${section.name}`,
        });
      });
    }
  }

  // ── leave requests ──
  const demoParent = data.parents.find((p) => p.userId);
  const demoTeacher = data.teachers.find((t) =>
    data.users.some(
      (u) => u._id.equals(t.userId) && u.email.startsWith("teacher@")
    )
  );
  const demoStaff = data.staff.find(
    (s) =>
      s.userId &&
      data.users.some(
        (u) => u._id.equals(s.userId!) && u.email.startsWith("staff@")
      )
  );
  const leaveRequests: Doc[] = [];
  const leave = (o: Record<string, unknown>) =>
    leaveRequests.push({
      ...base(),
      studentId: null,
      teacherId: null,
      staffId: null,
      decidedById: null,
      decidedAt: null,
      decisionNote: "",
      createdAt: day(-3),
      ...o,
    });
  if (demoParent && demoParent.childIds[0]) {
    leave({
      requesterUserId: demoParent.userId,
      subject: "student",
      studentId: demoParent.childIds[0],
      type: "family",
      fromDate: day(3),
      toDate: day(4),
      reason: "Family wedding upcountry.",
      status: "pending",
    });
    leave({
      requesterUserId: demoParent.userId,
      subject: "student",
      studentId: demoParent.childIds[0],
      type: "sick",
      fromDate: day(-12),
      toDate: day(-11),
      reason: "Fever and a visit to the clinic.",
      status: "approved",
      decidedById: adminId,
      decidedAt: day(-12),
      decisionNote: "Get well soon.",
    });
  }
  if (demoTeacher) {
    leave({
      requesterUserId: demoTeacher.userId,
      subject: "teacher",
      teacherId: demoTeacher._id,
      type: "casual",
      fromDate: day(7),
      toDate: day(7),
      reason: "CBC teacher training workshop.",
      status: "pending",
    });
  }
  if (demoStaff?.userId) {
    leave({
      requesterUserId: demoStaff.userId,
      subject: "staff",
      staffId: demoStaff._id,
      type: "sick",
      fromDate: day(-6),
      toDate: day(-6),
      reason: "Dentist appointment.",
      status: "approved",
      decidedById: adminId,
      decidedAt: day(-7),
    });
  }
  for (const [i, t] of data.teachers.slice(3, 6).entries()) {
    leave({
      requesterUserId: t.userId,
      subject: "teacher",
      teacherId: t._id,
      type: i === 1 ? "family" : "sick",
      fromDate: day(-20 + i * 5),
      toDate: day(-19 + i * 5),
      reason: i === 1 ? "Family emergency." : "Flu.",
      status: i === 2 ? "rejected" : "approved",
      decidedById: adminId,
      decidedAt: day(-21 + i * 5),
      decisionNote: i === 2 ? "Assessment week - please reschedule." : "",
    });
  }

  // ── admissions: a pipeline for next intake (Grade 1 mostly) ──
  const FIRST = [
    "Akinyi",
    "Kibet",
    "Wanjiku",
    "Kiprono",
    "Nyambura",
    "Ochieng",
    "Chebet",
    "Wafula",
    "Atieno",
    "Musyoka",
    "Njeri",
    "Kiptoo",
    "Muthoni",
    "Otieno",
  ];
  const LAST = [
    "Mulwa",
    "Mutua",
    "Nyaboke",
    "Wanjala",
    "Kariuki",
    "Omondi",
    "Kiprotich",
    "Wekesa",
  ];
  const STREETS = [
    "Ngong Road",
    "Waiyaki Way",
    "Moi Avenue",
    "Thika Road",
    "Langata Road",
    "Jogoo Road",
    "Kiambu Road",
    "Mombasa Road",
  ];
  const statuses = [
    "submitted",
    "submitted",
    "submitted",
    "reviewing",
    "reviewing",
    "interview",
    "interview",
    "offered",
    "offered",
    "rejected",
    "withdrawn",
    "submitted",
    "reviewing",
    "offered",
  ];
  const grade1 =
    classesThisYear.find((c) => c.name === "Grade 1") ?? classesThisYear[0]!;
  const admissions: Doc[] = statuses.map((status, i) => {
    const cls =
      i % 5 === 4
        ? (classesThisYear[Math.min(4, classesThisYear.length - 1)] ?? grade1)
        : grade1;
    const last = LAST[i % LAST.length]!;
    return {
      ...base(),
      applicationNumber: `APP-${now.getUTCFullYear()}-${String(i + 1).padStart(4, "0")}`,
      academicYearId: currentYear._id,
      desiredClassId: cls._id,
      firstName: FIRST[i]!,
      lastName: last,
      gender: i % 2 === 0 ? "female" : "male",
      dateOfBirth: new Date(
        Date.UTC(
          now.getUTCFullYear() - 6 - (cls === grade1 ? 0 : 4),
          (i * 2) % 12,
          5 + i
        )
      ).toISOString(),
      address: `${10 + i} ${STREETS[i % STREETS.length]}, Nairobi`,
      previousSchool: i % 3 === 0 ? "Bright Stars Kindergarten, Nairobi" : "",
      guardianFirstName: ["Wanjiku", "Kamau", "Esther", "Patrick"][i % 4]!,
      guardianLastName: last,
      guardianRelation: i % 2 === 0 ? "mother" : "father",
      guardianEmail: `family.${last.toLowerCase()}${i}@example.com`,
      guardianPhone: `+254 7${String(20 + i)} ${String(300 + i).padStart(3, "0")} ${String(400 + i).padStart(3, "0")}`,
      notes: status === "interview" ? "Sibling already at the school." : "",
      status,
      interviewAt:
        status === "interview"
          ? new Date(day(2 + i).getTime() + 10 * 3_600_000)
          : null,
      decisionNote:
        status === "rejected"
          ? "Class is full for this intake."
          : status === "offered"
            ? "Offer sent; awaiting acceptance."
            : "",
      studentId: null,
      createdAt: day(-30 + i * 2),
    };
  });

  // ── library ──
  const libraryBooks: Doc[] = BOOKS.map(([title, author, category], i) => ({
    ...base(),
    title,
    author,
    category,
    isbn: `978${String(100000000 + i * 7919).slice(0, 10)}`,
    shelf: `${category.slice(0, 1)}-${String(i + 1).padStart(2, "0")}`,
    copies: 1 + (i % 4),
  }));
  const libraryLoans: Doc[] = [];
  const outCount = new Map<string, number>();
  const demoStudent = data.students.find((s) => s.userId);
  const borrowers = [
    ...(demoStudent ? [demoStudent] : []),
    ...data.students.filter((_, i) => i % 13 === 0).slice(0, 30),
  ];
  borrowers.forEach((student, i) => {
    const book = libraryBooks[(i * 7) % libraryBooks.length]!;
    const key = book._id.toString();
    if ((outCount.get(key) ?? 0) >= (book.copies as number)) return;
    const returned = i % 4 === 3;
    const issuedAt = day(-25 + (i % 20));
    if (!returned) outCount.set(key, (outCount.get(key) ?? 0) + 1);
    libraryLoans.push({
      ...base(),
      bookId: book._id,
      borrowerType: "student",
      studentId: student._id,
      teacherId: null,
      staffId: null,
      issuedAt,
      dueAt: new Date(issuedAt.getTime() + 14 * 86_400_000),
      returnedAt: returned
        ? new Date(issuedAt.getTime() + 9 * 86_400_000)
        : null,
    });
  });
  if (demoTeacher) {
    libraryLoans.push({
      ...base(),
      bookId: libraryBooks[10]!._id,
      borrowerType: "teacher",
      studentId: null,
      teacherId: demoTeacher._id,
      staffId: null,
      issuedAt: day(-5),
      dueAt: day(16),
      returnedAt: null,
    });
  }

  // ── transport: primary and junior school learners ride ──
  const transportRoutes: Doc[] = ROUTES.map((r) => ({
    ...base(),
    name: r.name,
    vehicleNumber: r.vehicle,
    driverName: r.driver,
    driverPhone: `+254 7${String(60 + ROUTES.indexOf(r))} ${String(100 + ROUTES.indexOf(r)).padStart(3, "0")} ${String(200 + ROUTES.indexOf(r)).padStart(3, "0")}`,
    capacity: 45,
    stops: r.stops.map(([name, time]) => ({ name, time })),
  }));
  const riders = data.students.filter(
    (s) =>
      gradeOfStudent(s._id) > 0 && gradeOfStudent(s._id) <= 6 && rnd() < 0.42
  );
  const parentKids = new Set(
    (demoParent?.childIds ?? []).map((c) => c.toString())
  );
  for (const s of data.students) {
    if (parentKids.has(s._id.toString()) && !riders.includes(s)) riders.push(s);
  }
  const perRoute = new Map<number, number>();
  const transportAssignments: Doc[] = [];
  riders.forEach((s, i) => {
    let r = i % ROUTES.length;
    while ((perRoute.get(r) ?? 0) >= 45) r = (r + 1) % ROUTES.length;
    if ([...perRoute.values()].reduce((a, b) => a + b, 0) >= 45 * ROUTES.length)
      return;
    perRoute.set(r, (perRoute.get(r) ?? 0) + 1);
    const route = transportRoutes[r]!;
    const stops = route.stops as { name: string }[];
    transportAssignments.push({
      ...base(),
      routeId: route._id,
      studentId: s._id,
      stopName: stops[i % stops.length]!.name,
    });
  });

  // ── hostel: boarders from the upper grades ──
  const hostelRooms: Doc[] = [];
  for (const [building, gender] of [
    ["Simba House", "boys"],
    ["Twiga House", "girls"],
  ] as const) {
    for (let n = 1; n <= 10; n++) {
      hostelRooms.push({
        ...base(),
        building,
        roomNumber: `${n <= 5 ? 1 : 2}0${((n - 1) % 5) + 1}`,
        floor: n <= 5 ? "Ground" : "First",
        gender,
        capacity: 4,
      });
    }
  }
  const boarders = data.students.filter(
    (s) => gradeOfStudent(s._id) >= 8 && (s.userId !== null || rnd() < 0.35)
  );
  const fill = new Map<string, number>();
  const hostelAllocations: Doc[] = [];
  for (const s of boarders) {
    const want = s.gender === "female" ? "girls" : "boys";
    const room = hostelRooms.find(
      (r) =>
        r.gender === want &&
        (fill.get(r._id.toString()) ?? 0) < (r.capacity as number)
    );
    if (!room) continue;
    fill.set(room._id.toString(), (fill.get(room._id.toString()) ?? 0) + 1);
    hostelAllocations.push({
      ...base(),
      roomId: room._id,
      studentId: s._id,
      allocatedAt: new Date(currentYear.startDate),
      vacatedAt: null,
    });
  }

  return {
    timetableSlots,
    leaveRequests,
    admissions,
    libraryBooks,
    libraryLoans,
    transportRoutes,
    transportAssignments,
    hostelRooms,
    hostelAllocations,
  };
}
