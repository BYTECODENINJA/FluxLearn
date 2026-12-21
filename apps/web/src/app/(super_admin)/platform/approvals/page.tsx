"use client";

import { SchoolsDirectory } from "@/components/platform/schools_directory";

export default function ApprovalsPage() {
  return (
    <SchoolsDirectory
      title="Approvals"
      description="Schools waiting for a decision. Approve them or send them back with a reason."
      fixedStatus="pending_approval"
    />
  );
}
