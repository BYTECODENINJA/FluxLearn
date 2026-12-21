import type { Metadata } from "next";
import { QuickSchoolForm } from "./quick_school_form";

export const metadata: Metadata = {
  title: "Register your school",
  description: "Quick setup for your institution on fluxlearn.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function QuickSchoolOnboardingPage() {
  return <QuickSchoolForm />;
}
