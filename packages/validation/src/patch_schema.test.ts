import { describe, expect, it } from "vitest";
import {
  updateAcademicYearSchema,
  updateClassSchema,
  updateSectionSchema,
} from "./academics.js";
import {
  updateParentSchema,
  updateStaffSchema,
  updateStudentSchema,
  updateTeacherSchema,
} from "./people.js";
import { updateExamSchema } from "./gradebook.js";
import { updateFeeStructureSchema } from "./finance.js";
import { updateSalaryStructureSchema } from "./payroll.js";

// Zod 4 applies `.default()` inside `.partial()`. A PATCH must contain only
// the fields the caller sent, or an edit silently resets everything else.
describe("update schemas never inject defaults", () => {
  it.each([
    ["class", updateClassSchema, { name: "Grade 9" }],
    ["section", updateSectionSchema, { name: "B" }],
    ["academic year", updateAcademicYearSchema, { name: "2027-2028" }],
    ["student", updateStudentSchema, { firstName: "Ada" }],
    ["teacher", updateTeacherSchema, { firstName: "Ada" }],
    ["parent", updateParentSchema, { firstName: "Ada" }],
    ["staff", updateStaffSchema, { firstName: "Ada" }],
    ["exam", updateExamSchema, { name: "Midterm" }],
    ["fee structure", updateFeeStructureSchema, { name: "Tuition" }],
    ["salary structure", updateSalaryStructureSchema, { name: "Senior" }],
  ] as const)("%s", (_label, schema, body) => {
    expect(schema.parse(body)).toEqual(body);
  });

  it("still validates and stays strict", () => {
    expect(updateClassSchema.safeParse({ name: "" }).success).toBe(false);
    expect(updateClassSchema.safeParse({ nope: 1 }).success).toBe(false);
    expect(updateClassSchema.parse({ classTeacherId: null })).toEqual({
      classTeacherId: null,
    });
  });
});

describe("date-range PATCH schemas keep end after start", () => {
  it("rejects an exam whose end is before its start", () => {
    const res = updateExamSchema.safeParse({
      startDate: "2026-12-10",
      endDate: "2026-12-01",
    });
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(["endDate"]);
    expect(
      updateExamSchema.safeParse({
        startDate: "2026-12-01",
        endDate: "2026-12-01",
      }).success
    ).toBe(true);
  });

  it("rejects an academic year that ends on or before it starts", () => {
    expect(
      updateAcademicYearSchema.safeParse({
        startDate: "2027-06-01",
        endDate: "2027-06-01",
      }).success
    ).toBe(false);
    expect(
      updateAcademicYearSchema.safeParse({
        startDate: "2027-06-01",
        endDate: "2026-06-01",
      }).success
    ).toBe(false);
  });

  it("still accepts a single date (the route checks it against the stored one)", () => {
    expect(updateExamSchema.safeParse({ endDate: "2020-01-01" }).success).toBe(
      true
    );
    expect(
      updateAcademicYearSchema.safeParse({ startDate: "2030-01-01" }).success
    ).toBe(true);
  });
});
