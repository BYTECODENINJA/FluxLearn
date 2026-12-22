import { z } from "zod";
import {
  objectId,
  email,
  phone,
  paginationQuery,
  patchSchema,
} from "./common.js";

const personName = z.string().trim().min(1).max(80);
const optionalString = z.string().trim().max(240).optional();

// --- Teachers ---------------------------------------------------------------
export const createTeacherSchema = z
  .object({
    employeeId: z.string().trim().min(1).max(40),
    firstName: personName,
    lastName: personName,
    email,
    phone: phone.optional(),
    dateOfBirth: z.coerce.date().optional(),
    address: optionalString,
    qualification: z.string().trim().max(240).optional().default(""),
    subjectIds: z.array(objectId).default([]),
    joinedAt: z.coerce.date().optional(),
  })
  .strict();
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;

export const updateTeacherSchema = patchSchema(
  createTeacherSchema.omit({ email: true })
);
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;

export const listTeachersQuery = paginationQuery.extend({
  q: z.string().trim().optional(),
});

// --- Students ---------------------------------------------------------------
export const createStudentSchema = z
  .object({
    admissionNumber: z.string().trim().min(1).max(40),
    firstName: personName,
    lastName: personName,
    gender: z
      .enum(["male", "female", "other", "unspecified"])
      .default("unspecified"),
    phone: phone.optional(),
    dateOfBirth: z.coerce.date().optional(),
    address: optionalString,
    parentIds: z.array(objectId).default([]),
  })
  .strict();
export type CreateStudentInput = z.infer<typeof createStudentSchema>;

export const updateStudentSchema = patchSchema(createStudentSchema);
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;

export const listStudentsQuery = paginationQuery.extend({
  q: z.string().trim().optional(),
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  academicYearId: objectId.optional(),
});

// --- Parents ----------------------------------------------------------------
export const createParentSchema = z
  .object({
    firstName: personName,
    lastName: personName,
    email: email.optional(),
    relation: z
      .enum(["father", "mother", "guardian", "other"])
      .default("guardian"),
    occupation: z.string().trim().max(120).optional().default(""),
    phone: phone.optional(),
    address: optionalString,
    childIds: z.array(objectId).default([]),
  })
  .strict();
export type CreateParentInput = z.infer<typeof createParentSchema>;

export const updateParentSchema = patchSchema(createParentSchema);
export type UpdateParentInput = z.infer<typeof updateParentSchema>;

export const listParentsQuery = paginationQuery.extend({
  q: z.string().trim().optional(),
});

// --- Staff (non-teaching) ---------------------------------------------------
export const createStaffSchema = z
  .object({
    employeeId: z.string().trim().min(1).max(40),
    firstName: personName,
    lastName: personName,
    email: email.optional(),
    designation: z.string().trim().max(120).optional().default(""),
    department: z.string().trim().max(120).optional().default(""),
    phone: phone.optional(),
    dateOfBirth: z.coerce.date().optional(),
    address: optionalString,
    joinedAt: z.coerce.date().optional(),
  })
  .strict();
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = patchSchema(
  createStaffSchema.omit({ email: true })
);
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const listStaffQuery = paginationQuery.extend({
  q: z.string().trim().optional(),
});

// --- Enrollment -------------------------------------------------------------
export const enrollStudentSchema = z
  .object({
    studentId: objectId,
    academicYearId: objectId,
    sectionId: objectId,
    rollNumber: z.string().trim().max(20).optional(),
  })
  .strict();
export type EnrollStudentInput = z.infer<typeof enrollStudentSchema>;

export const updateEnrollmentSchema = z
  .object({
    sectionId: objectId.optional(),
    rollNumber: z.string().trim().max(20).optional(),
    status: z
      .enum(["active", "transferred", "graduated", "withdrawn"])
      .optional(),
  })
  .strict();
export type UpdateEnrollmentInput = z.infer<typeof updateEnrollmentSchema>;

export const listEnrollmentsQuery = paginationQuery.extend({
  academicYearId: objectId.optional(),
  sectionId: objectId.optional(),
  studentId: objectId.optional(),
});
