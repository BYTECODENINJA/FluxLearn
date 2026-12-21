import type { Metadata } from "next";
import { CreateSchoolForm } from "./create_school_form";
import { PageHeader } from "@/components/layout/page_header";

export const metadata: Metadata = {
  title: "New school",
  robots: { index: false, follow: false },
};

export default function NewSchoolPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Create a school"
        description="Set up a new school directly. The school will be created in active state and the owner will receive a password-setup email."
      />
      <CreateSchoolForm />
    </div>
  );
}
