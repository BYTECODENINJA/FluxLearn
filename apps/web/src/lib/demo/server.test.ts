import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../api_client";
import { demoRequest, resetDemoDb } from "./server";
import { seedDemoDb } from "./db";
import { isDemoPath } from "./mode";

const HEX = /^[0-9a-f]{24}$/u;

interface Row {
  _id: string;
  [key: string]: unknown;
}

async function get<T = Row[]>(
  path: string,
  query: Record<string, string> = {}
) {
  return (
    await demoRequest("GET", path, { pageSize: "100", ...query }, undefined)
  ).data as T;
}
async function send(method: string, path: string, body?: unknown) {
  return demoRequest(method, path, undefined, body);
}
async function rejects(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
  throw new Error("expected an ApiError");
}

beforeEach(() => resetDemoDb());

describe("demo school seed", () => {
  it("uses real ObjectId-shaped ids and consistent references", () => {
    const db = seedDemoDb();
    const all = [
      ...db.academicYears,
      ...db.subjects,
      ...db.classes,
      ...db.sections,
      ...db.teachers,
      ...db.students,
      ...db.parents,
      ...db.staff,
      ...db.enrollments,
    ];
    for (const doc of all) expect(doc._id).toMatch(HEX);
    expect(new Set(all.map((d) => d._id)).size).toBe(all.length);

    const current = db.academicYears.filter((y) => y.isCurrent);
    expect(current).toHaveLength(1);
    for (const e of db.enrollments) {
      const section = db.sections.find((s) => s._id === e.sectionId)!;
      const cls = db.classes.find((c) => c._id === section.classId)!;
      expect(db.students.some((s) => s._id === e.studentId)).toBe(true);
      expect(cls.academicYearId).toBe(e.academicYearId);
    }
    for (const section of db.sections) {
      const enrolled = db.enrollments.filter(
        (e) => e.sectionId === section._id
      ).length;
      expect(enrolled).toBeLessThanOrEqual(section.capacity);
    }
    for (const p of db.parents) {
      for (const child of p.childIds) {
        expect(db.students.find((s) => s._id === child)?.parentIds).toContain(
          p._id
        );
      }
    }
  });
});

describe("demo API", () => {
  it("only claims school-data routes", () => {
    expect(isDemoPath("/students?q=a")).toBe(true);
    expect(isDemoPath("/staff-attendance")).toBe(true);
    expect(isDemoPath("/dashboard/summary")).toBe(true);
    expect(isDemoPath("/auth/me")).toBe(false);
    expect(isDemoPath("/fee-invoices")).toBe(false);
    expect(isDemoPath("/platform/schools")).toBe(false);
  });

  it("answers lists in the API envelope with pagination meta", async () => {
    const res = await demoRequest(
      "GET",
      "/students",
      { page: 2, pageSize: 20 },
      undefined
    );
    expect(res.status).toBe(200);
    expect(res.meta).toMatchObject({
      pagination: { page: 2, pageSize: 20, totalPages: 3 },
    });
    expect((res.data as Row[]).length).toBe(20);
  });

  it("enriches lists so counts agree across pages", async () => {
    const classes = await get("/classes");
    const sections = await get("/sections");
    const students =
      await get<{ enrollment: { sectionId: string } | null }[]>("/students");
    const enrolled = students.filter((s) => s.enrollment).length;
    const fromClasses = classes.reduce(
      (n, c) => n + (c.studentCount as number),
      0
    );
    const fromSections = sections.reduce(
      (n, s) => n + (s.enrolledCount as number),
      0
    );
    expect(fromClasses).toBe(enrolled);
    expect(fromSections).toBe(enrolled);
    expect(students.some((s) => s.enrollment === null)).toBe(true);
    // List rows omit DOB and address, like the API.
    expect(students[0]).not.toHaveProperty("dateOfBirth");
  });

  it("runs the add -> enroll -> attendance flow and updates the summary", async () => {
    const yearId = (await get("/academic-years")).find((y) => y.isCurrent)!._id;
    const created = await send("POST", "/classes", {
      academicYearId: yearId,
      name: "Grade 10",
    });
    expect(created.status).toBe(201);
    const classId = (created.data as Row)._id;
    const section = (
      await send("POST", "/sections", { classId, name: "A", capacity: 2 })
    ).data as Row;
    const student = (
      await send("POST", "/students", {
        admissionNumber: "NEW-1",
        firstName: "Ada",
        lastName: "Lovelace",
      })
    ).data as Row;
    const enrolled = await send("POST", "/enrollments", {
      studentId: student._id,
      academicYearId: yearId,
      sectionId: section._id,
      rollNumber: "1",
    });
    expect(enrolled.status).toBe(201);

    const listed = await get<{ enrollment: { className: string } | null }[]>(
      "/students",
      {
        q: "Lovelace",
      }
    );
    expect(listed[0]!.enrollment?.className).toBe("Grade 10");

    const date = new Date().toISOString().slice(0, 10);
    await send("POST", "/attendance", {
      date,
      sectionId: section._id,
      entries: [{ studentId: student._id, status: "late" }],
    });

    const summary = await get<{ sections: Row[] }>("/attendance/summary", {
      date,
    });
    expect(
      summary.sections.find((s) => s.sectionId === section._id)
    ).toMatchObject({
      enrolled: 1,
      marked: 1,
      late: 1,
    });
  });

  it("applies the API's rules: validation, duplicates, capacity, delete guards", async () => {
    const bad = await rejects(send("POST", "/students", { firstName: "" }));
    expect(bad.code).toBe("VALIDATION_ERROR");
    expect(bad.status).toBe(400);

    const [first] = await get("/students");
    const dupe = await rejects(
      send("POST", "/students", {
        admissionNumber: first!.admissionNumber,
        firstName: "X",
        lastName: "Y",
      })
    );
    expect(dupe.status).toBe(409);

    // Grade 9 B has 7 seats and 6 students: one more fits, then it is full.
    const sections = await get("/sections");
    const small = sections.find(
      (s) => s.className === "Grade 9" && s.name === "B"
    )!;
    const unplaced = (
      await get<{ _id: string; enrollment: unknown }[]>("/students")
    ).filter((s) => !s.enrollment);
    const yearId = small.academicYearId as string;
    await send("POST", "/enrollments", {
      studentId: unplaced[0]!._id,
      academicYearId: yearId,
      sectionId: small._id,
    });
    const full = await rejects(
      send("POST", "/enrollments", {
        studentId: unplaced[1]!._id,
        academicYearId: yearId,
        sectionId: small._id,
      })
    );
    expect(full.status).toBe(409);
    expect(full.message).toMatch(/full/u);

    const guard = await rejects(send("DELETE", `/sections/${small._id}`));
    expect(guard.status).toBe(409);
    const classGuard = await rejects(
      send("DELETE", `/classes/${small.classId as string}`)
    );
    expect(classGuard.status).toBe(409);
  });

  it("re-seeds on reset, discarding demo edits", async () => {
    const before = (await get("/subjects")).length;
    await send("POST", "/subjects", { name: "Music", code: "MUS" });
    expect((await get("/subjects")).length).toBe(before + 1);
    resetDemoDb();
    expect((await get("/subjects")).length).toBe(before);
  });

  it("refuses routes it does not serve", async () => {
    const err = await rejects(send("POST", "/dashboard/summary", {}));
    expect(err.status).toBe(404);
  });
});
