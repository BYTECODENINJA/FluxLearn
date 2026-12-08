import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "./reset_password";

export const metadata: Metadata = {
  title: "Set a new password",
  description: "Choose a new fluxlearn password.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Set a new password
        </h1>
        <p className="text-muted-foreground text-sm">
          Choose a strong password – at least 8 characters, with upper, lower,
          and a digit.
        </p>
      </div>
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
