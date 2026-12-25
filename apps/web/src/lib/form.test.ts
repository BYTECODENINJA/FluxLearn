import { describe, expect, it } from "vitest";
import type { ResolverOptions } from "react-hook-form";
import {
  createClassSchema,
  createSectionSchema,
  updateClassSchema,
} from "@fluxlearn/validation/academics";
import {
  createAdmissionSchema,
  upsertTimetableSlotSchema,
} from "@fluxlearn/validation/operations";
import { blankToUndefined, schemaResolver } from "./form";

type Values = Record<string, unknown>;
const options = {
  fields: {},
  shouldUseNativeValidation: false,
} as ResolverOptions<Values>;
const resolver = schemaResolver<Values>(createAdmissionSchema);
const application: Values = {
  academicYearId: "a".repeat(24),
  desiredClassId: "b".repeat(24),
  firstName: "Ada",
  lastName: "Lovelace",
  gender: "unspecified",
  address: "",
  previousSchool: "",
  guardianFirstName: "Ann",
  guardianLastName: "Lovelace",
  guardianRelation: "mother",
  guardianEmail: "",
  guardianPhone: "",
  notes: "",
};

describe("admission form validation", () => {
  it("accepts a blank date of birth once it is undefined", async () => {
    const res = await resolver(
      { ...application, dateOfBirth: undefined },
      undefined,
      options
    );
    expect(res.errors).toEqual({});
  });

  it("rejects an empty-string date, so blank inputs must become undefined first", async () => {
    const res = await resolver(
      { ...application, dateOfBirth: "" },
      undefined,
      options
    );
    expect(res.errors.dateOfBirth).toBeDefined();
  });
});

// The class / section / timetable forms register their "No teacher" pickers
// with `setValueAs: blankToUndefined`. Without it the "" option failed the
// ObjectId check on a field that shows no error, so Create did nothing.
describe("optional pickers", () => {
  const id = "c".repeat(24);
  const newClass: Values = {
    academicYearId: "a".repeat(24),
    name: "Grade 1",
    description: "",
    subjectIds: [],
  };

  it("creates a class with no class teacher", async () => {
    const res = await schemaResolver<Values>(createClassSchema)(
      { ...newClass, classTeacherId: blankToUndefined("") },
      undefined,
      options
    );
    expect(res.errors).toEqual({});
  });

  it("would reject the raw empty picker value", async () => {
    const res = await schemaResolver<Values>(createClassSchema)(
      { ...newClass, classTeacherId: "" },
      undefined,
      options
    );
    expect(res.errors.classTeacherId).toBeDefined();
  });

  it("edits a class without a class teacher", async () => {
    const res = await schemaResolver<Values>(updateClassSchema)(
      { ...newClass, classTeacherId: blankToUndefined("") },
      undefined,
      options
    );
    expect(res.errors).toEqual({});
  });

  it("creates a section with no section teacher", async () => {
    const res = await schemaResolver<Values>(createSectionSchema)(
      { classId: id, name: "B", capacity: 30, teacherId: blankToUndefined("") },
      undefined,
      options
    );
    expect(res.errors).toEqual({});
  });

  it("saves a free period with no teacher", async () => {
    const res = await schemaResolver<Values>(upsertTimetableSlotSchema)(
      {
        sectionId: id,
        dayOfWeek: 1,
        period: 1,
        startTime: "08:00",
        endTime: "08:45",
        subjectId: blankToUndefined(""),
        teacherId: blankToUndefined(""),
        room: "",
      },
      undefined,
      options
    );
    expect(res.errors).toEqual({});
  });
});
