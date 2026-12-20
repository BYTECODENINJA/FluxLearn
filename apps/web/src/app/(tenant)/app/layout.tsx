import { Suspense } from "react";
import { AppFrame } from "@/components/layout/dashboard_shell";
import { type Metadata } from "next";
import { RequireRole } from "@/components/auth/require_role";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireRole
      allow={[
        "school_admin",
        "principal",
        "vice_principal",
        "teacher",
        "accountant",
        "student",
        "parent",
        "staff",
      ]}
      forbiddenRedirect="/welcome"
    >
      <AppFrame>
        {/* List pages keep filters in the URL (useSearchParams). */}
        <Suspense fallback={null}>{children}</Suspense>
      </AppFrame>
    </RequireRole>
  );
}
