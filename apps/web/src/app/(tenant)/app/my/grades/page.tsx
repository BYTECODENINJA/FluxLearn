"use client";

import { PageHeader } from "@/components/layout/page_header";
import { SelfStudent } from "@/components/records/self_student";
import { StudentGrades } from "@/components/records/student_grades";
import { StudentRemarks } from "@/components/records/student_remarks";

export default function MyGradesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="My grades"
        description="Marks for every exam, with a report card to download."
      />
      <SelfStudent>
        {(id) => (
          <div className="space-y-6">
            <StudentGrades studentId={id} />
            <StudentRemarks studentId={id} />
          </div>
        )}
      </SelfStudent>
    </div>
  );
}
