"use client";

// Types + hooks for the self-service API (/me) and the shared student record
// (/student-records). These are always answered by the real API: they're
// about the signed-in person, which the in-browser demo school doesn't model.

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api_client";
import { env } from "@/lib/env";
import type { CurrentEnrollment, PersonRef } from "@/lib/school_data";
import { useAuth } from "@/providers/auth_provider";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type MemberLink = "student" | "parent" | "teacher" | "staff";
export type Links = Record<MemberLink, boolean>;

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  total: number;
  rate: number;
}

export interface StudentSnapshot {
  _id: string;
  name: string;
  admissionNumber: string;
  placement: CurrentEnrollment | null;
  attendance: (AttendanceSummary & { today: AttendanceStatus | null }) | null;
  latestExam: {
    examId: string;
    name: string;
    percentage: number;
    letter: string;
    subjects: number;
  } | null;
  fees: {
    due: number;
    openInvoices: number;
    nextDue: {
      invoiceId: string;
      dueDate: string;
      remaining: number;
      overdue: boolean;
    } | null;
  } | null;
}

export interface OwnSection {
  _id: string;
  name: string;
  classId: string;
  className: string | null;
  capacity: number;
  enrolledCount: number;
  teacher: PersonRef | null;
  markedToday: boolean;
}

export interface MeSummary {
  school: { name: string; currency: string; locale: string } | null;
  links: Links;
  student: StudentSnapshot | null;
  children: StudentSnapshot[] | null;
  teaching: {
    sections: OwnSection[];
    studentCount: number;
    registersPending: number;
  } | null;
  employee: {
    kind: "teacher" | "staff";
    attendance: {
      today: AttendanceStatus | null;
      month: Omit<AttendanceSummary, "rate">;
    } | null;
    latestPayslip: {
      _id: string;
      year: number;
      month: number;
      netAmount: number;
      status: string;
    } | null;
  } | null;
}

export interface MyProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  authProviders: string[];
  hasPassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  role: string;
  school: { id: string; name: string } | null;
  links: Links;
}

export interface LinkedStudent {
  _id: string;
  name: string;
  firstName: string;
  lastName: string;
  admissionNumber: string;
  relation: "self" | "child";
  placement: CurrentEnrollment | null;
}

export interface StudentAccess {
  relation: "school" | "teacher" | "self" | "child" | null;
  profile: boolean;
  attendance: boolean;
  grades: boolean;
  remarks: ("private" | "parent" | "public")[];
  fees: boolean;
  pay: boolean;
}

export interface StudentRecord {
  student: {
    _id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
    gender: string;
  };
  placement: CurrentEnrollment | null;
  parents: { _id: string; name: string; relation: string }[];
  access: StudentAccess;
}

export interface AttendanceHistory {
  records: { date: string; status: AttendanceStatus; note: string }[];
  summary: AttendanceSummary;
  range: { from: string; to: string };
}

export interface ExamResult {
  exam: { _id: string; name: string; startDate: string; endDate: string };
  subjects: {
    subjectId: string;
    subject: string;
    code: string;
    marksObtained: number;
    maxMarks: number;
    percentage: number;
    letter: string;
    remark: string;
  }[];
  totals: {
    marksObtained: number;
    maxMarks: number;
    percentage: number;
    letter: string;
  };
}

export interface RemarkItem {
  _id: string;
  type: string;
  visibility: "private" | "parent" | "public";
  body: string;
  createdAt: string;
  author: string;
  authorId: string;
}

export interface InvoiceItem {
  _id: string;
  invoiceNumber: string;
  periodKey: string;
  lines: { name: string; amount: number }[];
  totalAmount: number;
  amountPaid: number;
  amountWaived: number;
  remaining: number;
  dueDate: string;
  status: "pending" | "partial" | "paid" | "waived" | "cancelled";
}

export interface PaymentItem {
  _id: string;
  invoiceId: string;
  amount: number;
  method: string;
  receiptNumber: string;
  receivedAt: string;
}

export interface StudentFees {
  invoices: InvoiceItem[];
  payments: PaymentItem[];
  totals: { due: number };
  currency: string;
  locale: string;
  canPay: boolean;
}

export interface EmployeeAttendance {
  linked: boolean;
  range: { from: string; to: string };
  records: { date: string; status: AttendanceStatus; note: string }[];
  summary: AttendanceSummary;
}

export interface PayslipItem {
  _id: string;
  payslipNumber: string;
  year: number;
  month: number;
  baseAmount?: number;
  earnings?: number;
  deductions?: number;
  netAmount: number;
  status: string;
  paidAt: string | null;
}

export interface MyPayslips {
  linked: boolean;
  currency: string;
  locale: string;
  items: PayslipItem[];
}

/** URL for a PDF the browser opens directly (same-origin cookies apply). */
export function apiFileUrl(path: string): string {
  return `${env.API_BASE_URL}${path}`;
}

export function useMeSummary(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "summary", user?.id],
    queryFn: () => api.get<MeSummary>("/me/summary"),
    enabled: enabled && Boolean(user?.schoolId),
    staleTime: 30_000,
  });
}

/** Which people records belong to the signed-in user (drives the "My" menu). */
export function useMyLinks(): { links: Links | null; loading: boolean } {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["me", "profile", user?.id],
    queryFn: () => api.get<MyProfile>("/me/profile"),
    enabled: Boolean(user?.schoolId) && user?.role !== "super_admin",
    staleTime: 5 * 60_000,
  });
  return { links: q.data?.links ?? null, loading: q.isLoading };
}

export function useMyProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "profile", user?.id],
    queryFn: () => api.get<MyProfile>("/me/profile"),
    enabled: Boolean(user),
    staleTime: 5 * 60_000,
  });
}

export function useLinkedStudents() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "students", user?.id],
    queryFn: () => api.get<LinkedStudent[]>("/me/students"),
    enabled: Boolean(user?.schoolId),
  });
}

export function useMySections(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "sections", user?.id],
    queryFn: () => api.get<OwnSection[]>("/me/sections"),
    enabled: enabled && Boolean(user?.schoolId),
    staleTime: 60_000,
  });
}

export function useStudentRecord(id: string | undefined) {
  return useQuery({
    queryKey: ["student-record", id],
    queryFn: () => api.get<StudentRecord>(`/student-records/${id}`),
    enabled: Boolean(id),
    retry: false,
  });
}
