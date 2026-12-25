import { z } from "zod";
import {
  email,
  objectId,
  paginationQuery,
  patchSchema,
  phone,
} from "./common.js";

// timetable, leave, admissions, library, transport, hostel.

const time = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/u, "Use 24-hour time like 08:30.");
const dateOnly = z.coerce.date();

// ── Timetable ───────────────────────────────────────────────────────────────
export const timetableQuery = z.object({ sectionId: objectId }).strict();

export const upsertTimetableSlotSchema = z
  .object({
    sectionId: objectId,
    dayOfWeek: z.coerce.number().int().min(1).max(7),
    period: z.coerce.number().int().min(1).max(16),
    startTime: time,
    endTime: time,
    subjectId: objectId.nullable().optional(),
    teacherId: objectId.nullable().optional(),
    room: z.string().trim().max(40).optional().default(""),
  })
  .strict()
  .refine((v) => v.startTime < v.endTime, {
    message: "The period must end after it starts.",
    path: ["endTime"],
  });
export type UpsertTimetableSlotInput = z.infer<
  typeof upsertTimetableSlotSchema
>;

// ── Leave ───────────────────────────────────────────────────────────────────
export const LEAVE_TYPES = ["sick", "casual", "family", "other"] as const;
export const LEAVE_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;

export const createLeaveSchema = z
  .object({
    // Parents pick which child; everyone else requests for themselves.
    studentId: objectId.optional(),
    type: z.enum(LEAVE_TYPES),
    fromDate: dateOnly,
    toDate: dateOnly,
    reason: z.string().trim().min(3).max(1000),
  })
  .strict()
  .refine((v) => v.fromDate <= v.toDate, {
    message: "The leave must end on or after the day it starts.",
    path: ["toDate"],
  });
export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;

export const decideLeaveSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    note: z.string().trim().max(500).optional().default(""),
  })
  .strict();
export type DecideLeaveInput = z.infer<typeof decideLeaveSchema>;

export const listLeaveQuery = paginationQuery.extend({
  status: z.enum(LEAVE_STATUSES).optional(),
  scope: z.enum(["mine", "all"]).optional().default("mine"),
});

// ── Admissions ──────────────────────────────────────────────────────────────
export const ADMISSION_STATUSES = [
  "submitted",
  "reviewing",
  "interview",
  "offered",
  "enrolled",
  "rejected",
  "withdrawn",
] as const;

const admissionShape = z
  .object({
    academicYearId: objectId,
    desiredClassId: objectId,
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    gender: z
      .enum(["male", "female", "other", "unspecified"])
      .default("unspecified"),
    dateOfBirth: dateOnly.nullable().optional(),
    address: z.string().trim().max(240).nullable().optional(),
    previousSchool: z.string().trim().max(120).optional().default(""),
    guardianFirstName: z.string().trim().min(1).max(80),
    guardianLastName: z.string().trim().min(1).max(80),
    guardianRelation: z
      .enum(["father", "mother", "guardian", "other"])
      .default("guardian"),
    guardianEmail: z
      .union([email, z.literal("")])
      .optional()
      .default(""),
    guardianPhone: z
      .union([phone, z.literal("")])
      .nullable()
      .optional(),
    notes: z.string().trim().max(2000).optional().default(""),
  })
  .strict();

export const createAdmissionSchema = admissionShape;
export type CreateAdmissionInput = z.infer<typeof createAdmissionSchema>;
export const updateAdmissionSchema = patchSchema(admissionShape);
export type UpdateAdmissionInput = z.infer<typeof updateAdmissionSchema>;

// Moves along the pipeline. "enrolled" only happens through the enroll call.
export const admissionStatusSchema = z
  .object({
    status: z.enum([
      "submitted",
      "reviewing",
      "interview",
      "offered",
      "rejected",
      "withdrawn",
    ]),
    interviewAt: z.coerce.date().nullable().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type AdmissionStatusInput = z.infer<typeof admissionStatusSchema>;

export const enrollAdmissionSchema = z
  .object({
    sectionId: objectId,
    admissionNumber: z.string().trim().min(1).max(40),
    rollNumber: z.string().trim().max(20).optional(),
  })
  .strict();
export type EnrollAdmissionInput = z.infer<typeof enrollAdmissionSchema>;

export const listAdmissionsQuery = paginationQuery.extend({
  status: z.enum(ADMISSION_STATUSES).optional(),
  q: z.string().trim().max(80).optional(),
});

// ── Library ─────────────────────────────────────────────────────────────────
const bookShape = z
  .object({
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().max(120).optional().default(""),
    isbn: z.string().trim().max(20).optional().default(""),
    category: z.string().trim().max(60).optional().default(""),
    shelf: z.string().trim().max(20).optional().default(""),
    copies: z.coerce.number().int().min(0).max(10_000).default(1),
  })
  .strict();
export const createBookSchema = bookShape;
export type CreateBookInput = z.infer<typeof createBookSchema>;
export const updateBookSchema = patchSchema(bookShape);

export const listBooksQuery = paginationQuery.extend({
  q: z.string().trim().max(80).optional(),
});

export const issueLoanSchema = z
  .object({
    bookId: objectId,
    borrowerType: z.enum(["student", "teacher", "staff"]),
    borrowerId: objectId,
    dueAt: z.coerce.date(),
  })
  .strict();
export type IssueLoanInput = z.infer<typeof issueLoanSchema>;

export const listLoansQuery = paginationQuery.extend({
  status: z.enum(["out", "overdue", "returned"]).optional(),
});

// ── Transport ───────────────────────────────────────────────────────────────
const routeShape = z
  .object({
    name: z.string().trim().min(1).max(80),
    vehicleNumber: z.string().trim().max(30).optional().default(""),
    driverName: z.string().trim().max(80).optional().default(""),
    driverPhone: z
      .union([phone, z.literal("")])
      .optional()
      .default(""),
    capacity: z.coerce.number().int().min(0).max(200).default(40),
    stops: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(80),
            time: z
              .union([time, z.literal("")])
              .optional()
              .default(""),
          })
          .strict()
      )
      .max(50)
      .default([]),
  })
  .strict();
export const createRouteSchema = routeShape;
export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export const updateRouteSchema = patchSchema(routeShape);

export const assignRiderSchema = z
  .object({
    studentId: objectId,
    stopName: z.string().trim().max(80).optional().default(""),
  })
  .strict();
export type AssignRiderInput = z.infer<typeof assignRiderSchema>;

// ── Hostel ──────────────────────────────────────────────────────────────────
const roomShape = z
  .object({
    building: z.string().trim().min(1).max(60),
    roomNumber: z.string().trim().min(1).max(20),
    floor: z.string().trim().max(20).optional().default(""),
    gender: z.enum(["boys", "girls", "mixed"]).default("mixed"),
    capacity: z.coerce.number().int().min(1).max(50).default(4),
  })
  .strict();
export const createRoomSchema = roomShape;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export const updateRoomSchema = patchSchema(roomShape);

export const allocateBedSchema = z.object({ studentId: objectId }).strict();
export type AllocateBedInput = z.infer<typeof allocateBedSchema>;

// Generic :id + :subId path params for nested routes.
export const idSubIdParams = z
  .object({ id: objectId, subId: objectId })
  .strict();
