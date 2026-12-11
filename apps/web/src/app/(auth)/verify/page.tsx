import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyContent } from "./verify_content_form";

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Confirm your fluxlearn email address.",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={<p className="text-muted-foreground text-sm">Verifying…</p>}
    >
      <VerifyContent />
    </Suspense>
  );
}
