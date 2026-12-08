import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { VerifyEmailForm } from "./verify_form";

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Confirm your email address to finish setting up your account.",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage(): ReactElement {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Verify your email
        </h1>
        <p className="text-muted-foreground text-sm">
          Open the link we emailed you, or enter the 6-digit code below.
        </p>
      </div>
      <Suspense fallback={null}>
        <VerifyEmailForm />
      </Suspense>
    </div>
  );
}
