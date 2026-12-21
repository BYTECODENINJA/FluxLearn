import { z } from "zod";
import { objectId, paginationQuery, patchSchema } from "./common.js";

// --- Academic years ---------------------------------------------------------
const academicYearShape = z
  .object({
    name: z.string().trim().min(2).max(40),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    isCurrent: z.boolean().default(false),
  })
  .strict();

export const createAcademicYearSchema = academicYearShape.refine(
  (v) => v.endDate > v.startDate,
  {
    message: "endDate must be after startDate",
    path: ["endDate"],
  }
);
export type CreateAcademicYearInput = z.infer<typeof createAcademicYearSchema>;

// Built from the raw shape: the refined create schema can't be extended.
// Both dates in one PATCH must be in order; a single date is checked against
// the stored one by the API route.
export const updateAcademicYearSchema = patchSchema(academicYearShape).refine(
  (v) => !v.startDate || !v.endDate || v.endDate > v.startDate,
  { message: "endDate must be after startDate", path: ["endDate"] }
);
export type UpdateAcademicYearInput = z.infer<typeof updateAcademicYearSchema>;

export const listAcademicYearsQuery = paginationQuery;

// --- Subjects ---------------------------------------------------------------
export const createSubjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    code: z.string().trim().min(1).max(20),
    description: z.string().trim().max(500).optional().default(""),
  })
  .strict();
export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;

export const updateSubjectSchema = patchSchema(createSubjectSchema);
export type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;

export const listSubjectsQuery = paginationQuery.extend({
  q: z.string().trim().optional(),
});

// --- Classes ----------------------------------------------------------------
export const createClassSchema = z
  .object({
    academicYearId: objectId,
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(500).optional().default(""),
    classTeacherId: objectId.optional(),
    subjectIds: z.array(objectId).default([]),
  })
  .strict();
export type CreateClassInput = z.infer<typeof createClassSchema>;

// `classTeacherId: null` unassigns the homeroom teacher.
export const updateClassSchema = patchSchema(createClassSchema)
  .extend({ classTeacherId: objectId.nullable().optional() })
  .strict();
export type UpdateClassInput = z.infer<typeof updateClassSchema>;

export const assignClassTeacherSchema = z
  .object({ teacherId: objectId })
  .strict();
export type AssignClassTeacherInput = z.infer<typeof assignClassTeacherSchema>;

export const listClassesQuery = paginationQuery.extend({
  academicYearId: objectId.optional(),
});

// --- Sections ---------------------------------------------------------------
export const createSectionSchema = z
  .object({
    classId: objectId,
    name: z.string().trim().min(1).max(20),
    capacity: z.coerce.number().int().nonnegative().max(1000).default(40),
    teacherId: objectId.optional(),
  })
  .strict();
export type CreateSectionInput = z.infer<typeof createSectionSchema>;

// `teacherId: null` unassigns the section teacher.
export const updateSectionSchema = patchSchema(createSectionSchema)
  .extend({ teacherId: objectId.nullable().optional() })
  .strict();
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;

export const listSectionsQuery = paginationQuery.extend({
  classId: objectId.optional(),
});
