// STAGED - the sample data arrives with sample mode, near the end of the course.
// Until then the switch exists but there is nothing to show, so every list is empty.

export interface SampleSchool {
  _id: string;
  name: string;
  type: string;
  contactEmail: string;
  expectedStudentCount: number;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  createdAt: string;
}

export const SAMPLE_PLATFORM = undefined;
export const SAMPLE_SCHOOLS: SampleSchool[] = [];
export const SAMPLE_LISTS: Record<string, object[]> = {};
