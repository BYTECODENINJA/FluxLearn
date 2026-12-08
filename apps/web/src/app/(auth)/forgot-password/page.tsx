import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./forgot_password_form";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Reset your fluxlearn password.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Reset your password
        </h1>
        <p className="text-muted-foreground text-sm">
          Tell us your email and we&apos;ll send you a link to set a new
          password.
        </p>
      </div>
      <ForgotPasswordForm />
      <p className="text-sm">
        <Link
          href="/login"
          className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          ← Back to log in
        </Link>
      </p>
    </div>
  );
}
