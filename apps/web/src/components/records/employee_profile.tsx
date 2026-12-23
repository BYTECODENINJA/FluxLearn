"use client";

// Profile body shared by teachers and non-teaching staff: details, then
// attendance and payslips when the viewer may see them.

import {
  apiFileUrl,
  type AttendanceStatus,
  type AttendanceSummary,
  type PayslipItem,
} from "@/lib/me_data";
import { DataCard } from "@/components/data/data_card";
import {
  DetailList,
  RecentAttendance,
} from "@/components/records/profile_parts";
import { PayslipList } from "@/components/records/payslip_list";

export interface EmployeeRecords {
  attendance: {
    summary: AttendanceSummary | null;
    records: { date: string; status: AttendanceStatus; note: string }[];
  } | null;
  payslips: PayslipItem[] | null;
}

export function EmployeeBody({
  details,
  records,
  children,
}: {
  details: [string, React.ReactNode][];
  records: EmployeeRecords | undefined;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6">
        <DataCard title="Details">
          <DetailList rows={details} />
        </DataCard>
        {children}
      </div>
      <div className="space-y-6 xl:col-span-2">
        {records?.attendance ? (
          <RecentAttendance
            summary={records.attendance.summary}
            records={records.attendance.records}
          />
        ) : null}
        {records?.payslips ? (
          <DataCard title="Payslips" description="The last 12 months.">
            <PayslipList
              items={records.payslips}
              pdfUrl={(p) => apiFileUrl(`/salary-records/${p._id}/payslip.pdf`)}
            />
          </DataCard>
        ) : null}
      </div>
    </div>
  );
}
