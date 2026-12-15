"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api_client";
import { useSampleMode } from "@/providers/sample_mode";

// Shapes returned by the academics + people list endpoints.
export interface PersonRef {
  _id: string;
  name: string;
}

export interface AcademicYearRow {
  _id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface SubjectRow {
  _id: string;
  name: string;
  code: string;
  description: string;
}

export interface ClassRow {
  _id: string;
  name: string;
  academicYearId: string;
  description: string;
  classTeacherId: string | null;
  subjectIds?: string[];
  classTeacher?: PersonRef | null;
  academicYear?: { _id: string; name: string; isCurrent: boolean } | null;
  sectionCount?: number;
  studentCount?: number;
}

export interface SectionRow {
  _id: string;
  classId: string;
  name: string;
  capacity: number;
  teacherId: string | null;
  teacher?: PersonRef | null;
  className?: string | null;
  academicYearId?: string | null;
  enrolledCount?: number;
}

export interface TeacherRow {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  qualification: string;
  phone?: string;
  subjectIds?: string[];
  joinedAt?: string | null;
  assignments?: { classes: string[]; sections: string[] };
}

export interface CurrentEnrollment {
  _id: string;
  academicYearId: string;
  sectionId: string;
  sectionName: string | null;
  classId: string | null;
  className: string | null;
  rollNumber: string | null;
}

export interface StudentRow {
  _id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "unspecified";
  phone?: string;
  parentIds?: string[];
  enrollment?: CurrentEnrollment | null;
}

// The list endpoints cap pageSize at 100; option lists use one full page.
const ALL = { pageSize: 100 } as const;

// In sample mode the API client answers from the demo school, so the same
// hook serves both; the key keeps demo and real results apart in the cache.
function useAll<T>(
  key: string,
  path: string,
  query: Record<string, string> = {},
  enabled = true
) {
  const sample = useSampleMode();
  const q = useQuery({
    queryKey: [key, "all", query, sample.on ? "demo" : "live"],
    queryFn: () => api.get<T[]>(path, { query: { ...ALL, ...query } }),
    enabled,
    staleTime: 30_000,
  });
  return { data: q.data ?? [], isLoading: q.isLoading && enabled };
}

export function useAcademicYears() {
  return useAll<AcademicYearRow>("academic-years", "/academic-years");
}

export function useSubjects() {
  return useAll<SubjectRow>("subjects", "/subjects");
}

export function useClasses(academicYearId?: string) {
  return useAll<ClassRow>(
    "classes",
    "/classes",
    academicYearId ? { academicYearId } : {}
  );
}

export function useSections(classId?: string, enabled = true) {
  return useAll<SectionRow>(
    "sections",
    "/sections",
    classId ? { classId } : {},
    enabled
  );
}

export function useTeachers() {
  return useAll<TeacherRow>("teachers", "/teachers");
}

export function currentYear(
  years: AcademicYearRow[]
): AcademicYearRow | undefined {
  return years.find((y) => y.isCurrent) ?? years[0];
}
