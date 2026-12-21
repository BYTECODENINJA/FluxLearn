"use client";

import { SchoolsDirectory } from "@/components/platform/schools_directory";

export default function PlatformSchoolsPage() {
  return (
    <SchoolsDirectory
      title="Schools"
      description="Every school across the platform. Approve, reject, suspend, or reactivate."
    />
  );
}
