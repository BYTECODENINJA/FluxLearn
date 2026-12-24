"use client";

import { useAuth } from "@/providers/auth_provider";
import { useMyLinks } from "@/lib/me_data";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { AttendanceCalendar } from "@/components/records/attendance_calendar";
import { SelfStudent } from "@/components/records/self_student";

export default function MyAttendancePage() {
  const { user } = useAuth();
  const { links, loading } = useMyLinks();
  const employee =
    (links?.teacher || links?.staff) &&
    user?.permissions.includes("staff_attendance:read:own");

  return (
    <div className="space-y-8">
      <PageHeader
        title="My attendance"
        description="Your record, one month at a time."
      />
      {loading ? (
        <div
          className="bg-card h-64 animate-pulse rounded-2xl border"
          aria-busy="true"
        />
      ) : null}
      {links?.student ? (
        <SelfStudent>
          {(id) => (
            <AttendanceCalendar
              path={`/student-records/${id}/attendance`}
              queryKey={["student-record", id, "attendance"]}
              title="Class attendance"
            />
          )}
        </SelfStudent>
      ) : null}
      {employee ? (
        <AttendanceCalendar
          path="/me/staff-attendance"
          queryKey={["me", "staff-attendance"]}
          title="Staff attendance"
        />
      ) : null}
      {links && !links.student && !employee ? (
        <DataCard>
          <EmptyState
            title="Nothing to show"
            description="Attendance appears here for students, teachers and staff linked to a school record."
          />
        </DataCard>
      ) : null}
    </div>
  );
}
