import { z } from "zod";
import { objectId, paginationQuery, patchSchema } from "./common.js";

// --- Exams ----------------------------------------------------------------
const examShape = z
  .object({
    academicYearId: objectId,
    name: z.string().trim().min(2).max(120),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    maxMarks: z.coerce.number().int().positive().max(1000).default(100),
    subjectIds: z.array(objectId).default([]),
    classIds: z.array(objectId).default([]),
    description: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const createExamSchema = examShape.refine(
  (v) => v.endDate >= v.startDate,
  {
    message: "endDate must be >= startDate",
    path: ["endDate"],
  }
);
export type CreateExamInput = z.infer<typeof createExamSchema>;

// When a PATCH carries both dates they must be in order. A PATCH with one
// date is checked against the stored other date by the API route.
export const updateExamSchema = patchSchema(examShape).refine(
  (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
  { message: "endDate must be >= startDate", path: ["endDate"] }
);
export type UpdateExamInput = z.infer<typeof updateExamSchema>;

export const listExamsQuery = paginationQuery.extend({
  academicYearId: objectId.optional(),
});
export type ListExamsQuery = z.infer<typeof listExamsQuery>;

// --- Grades ---------------------------------------------------------------
const gradeLine = z
  .object({
    studentId: objectId,
    marksObtained: z.coerce.number().min(0),
    remark: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const bulkEnterGradesSchema = z
  .object({
    examId: objectId,
    subjectId: objectId,
    sectionId: objectId,
    entries: z.array(gradeLine).min(1).max(500),
  })
  .strict();
export type BulkEnterGradesInput = z.infer<typeof bulkEnterGradesSchema>;

export const listGradesQuery = z.object({
  examId: objectId,
  sectionId: objectId,
  subjectId: objectId,
});
export type ListGradesQuery = z.infer<typeof listGradesQuery>;

// --- Remarks --------------------------------------------------------------
export const createRemarkSchema = z
  .object({
    studentId: objectId,
    examId: objectId.optional(),
    sectionId: objectId.optional(),
    type: z.enum(["behavior", "academic", "attendance", "general"]),
    visibility: z.enum(["private", "parent", "public"]).default("parent"),
    body: z.string().trim().min(1).max(2000),
  })
  .strict();
export type CreateRemarkInput = z.infer<typeof createRemarkSchema>;

export const listRemarksQuery = paginationQuery.extend({
  studentId: objectId.optional(),
  examId: objectId.optional(),
  sectionId: objectId.optional(),
  type: z.enum(["behavior", "academic", "attendance", "general"]).optional(),
});
export type ListRemarksQuery = z.infer<typeof listRemarksQuery>;
