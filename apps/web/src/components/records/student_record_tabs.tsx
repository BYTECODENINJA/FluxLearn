"use client";

// The tabs of one student's record: attendance, grades, remarks, fees. Used
// by a parent's child page and the admin student profile. Each tab appears
// only when /student-records says the viewer may see that area. The open tab
// lives in ?tab= so links can point straight at it.

import { useListParams } from "@/lib/use_list_params";
import type { StudentAccess } from "@/lib/me_data";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttendanceCalendar } from "@/components/records/attendance_calendar";
import { StudentGrades } from "@/components/records/student_grades";
import { StudentRemarks } from "@/components/records/student_remarks";
import { StudentFees } from "@/components/records/students_fees";

const KEYS = ["tab"] as const;

export function StudentRecordTabs({
  studentId,
  access,
}: {
  studentId: string;
  access: StudentAccess;
}) {
  const url = useListParams(KEYS);
  const tabs = [
    access.attendance && { value: "attendance", label: "Attendance" },
    access.grades && { value: "grades", label: "Grades" },
    access.remarks.length > 0 && { value: "remarks", label: "Remarks" },
    access.fees && { value: "fees", label: "Fees" },
  ].filter((t): t is { value: string; label: string } => Boolean(t));

  if (tabs.length === 0) return null;
  const current = tabs.some((t) => t.value === url.values.tab)
    ? url.values.tab
    : tabs[0]!.value;

  return (
    <Tabs
      defaultValue={current}
      value={current}
      onValueChange={(v) => url.set({ tab: v === tabs[0]!.value ? "" : v })}
      className="space-y-4"
    >
      <TabsList>
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {access.attendance ? (
        <TabsContent value="attendance">
          <AttendanceCalendar
            path={`/student-records/${studentId}/attendance`}
            queryKey={["student-record", studentId, "attendance"]}
          />
        </TabsContent>
      ) : null}
      {access.grades ? (
        <TabsContent value="grades">
          <StudentGrades studentId={studentId} />
        </TabsContent>
      ) : null}
      {access.remarks.length > 0 ? (
        <TabsContent value="remarks">
          <StudentRemarks
            studentId={studentId}
            showVisibility={access.remarks.includes("private")}
          />
        </TabsContent>
      ) : null}
      {access.fees ? (
        <TabsContent value="fees">
          <StudentFees studentId={studentId} />
        </TabsContent>
      ) : null}
    </Tabs>
  );
}
