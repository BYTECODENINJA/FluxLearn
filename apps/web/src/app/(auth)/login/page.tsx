import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { LoginForm } from "./login_form";
import { OAuthButtons, OrDivider } from "../google_sign_in_button";
import { RedirectIfAuthenticated } from "@/components/auth/redirect_if_authenticated";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to your fluxlearn account.",
  robots: { index: false, follow: false },
};

export default function LoginPage(): ReactElement {
  return (
    <Suspense fallback={null}>
      <RedirectIfAuthenticated>
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Welcome back
            </h1>
            <p className="text-muted-foreground text-sm">
              Log in to pick up where you left off.
            </p>
          </div>
          <OAuthButtons />
          <OrDivider />
          <LoginForm />
          <p className="text-muted-foreground text-sm">
            Trouble signing in?{" "}
            <Link
              href="/forgot-password"
              className="text-foreground underline-offset-4 hover:underline"
            >
              Reset your password
            </Link>
            .
          </p>
        </div>
      </RedirectIfAuthenticated>
    </Suspense>
  );
}
