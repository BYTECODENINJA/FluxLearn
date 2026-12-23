import { z } from "zod";
import { objectId, paginationQuery } from "./common.js";

export const attendanceStatus = z.enum([
  "present",
  "absent",
  "late",
  "excused",
]);

export const listAttendanceQuery = z.object({
  date: z.coerce.date(),
  sectionId: objectId,
});
export type ListAttendanceQuery = z.infer<typeof listAttendanceQuery>;

const attendanceLine = z
  .object({
    studentId: objectId,
    status: attendanceStatus,
    note: z.string().trim().max(280).optional().default(""),
  })
  .strict();

export const bulkMarkAttendanceSchema = z
  .object({
    date: z.coerce.date(),
    sectionId: objectId,
    entries: z.array(attendanceLine).min(1).max(500),
  })
  .strict();
export type BulkMarkAttendanceInput = z.infer<typeof bulkMarkAttendanceSchema>;

// Per-section overview for one day: who has been marked, and how.
export const attendanceSummaryQuery = z.object({
  date: z.coerce.date(),
});
export type AttendanceSummaryQuery = z.infer<typeof attendanceSummaryQuery>;

// --- Staff attendance -----------------------------------------------------
export const listStaffAttendanceQuery = z.object({
  date: z.coerce.date(),
});
export type ListStaffAttendanceQuery = z.infer<typeof listStaffAttendanceQuery>;

const staffAttendanceLine = z
  .object({
    teacherId: objectId.optional(),
    staffId: objectId.optional(),
    status: attendanceStatus,
    note: z.string().trim().max(280).optional().default(""),
  })
  .strict()
  .refine((v) => Boolean(v.teacherId) !== Boolean(v.staffId), {
    message: "Each entry must reference exactly one of teacherId or staffId",
  });

export const bulkMarkStaffAttendanceSchema = z
  .object({
    date: z.coerce.date(),
    entries: z.array(staffAttendanceLine).min(1).max(500),
  })
  .strict();
export type BulkMarkStaffAttendanceInput = z.infer<
  typeof bulkMarkStaffAttendanceSchema
>;

// --- Attendance history (read-only) ---------------------------------------
export const attendanceHistoryQuery = paginationQuery.extend({
  studentId: objectId.optional(),
  sectionId: objectId.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
