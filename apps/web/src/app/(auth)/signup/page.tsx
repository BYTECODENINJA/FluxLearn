import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SignupForm } from "./signup_form";
import { RegisterForm } from "./register_form";
import { OAuthButtons, OrDivider } from "../google_sign_in_button";
import { AuthStagger, AuthTabFade } from "../auth_motion";
import { RedirectIfAuthenticated } from "@/components/auth/redirect_if_authenticated";

export const metadata: Metadata = {
  title: "Sign up",
  description:
    "Create a fluxlearn account, or apply to bring your school onboard.",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <RedirectIfAuthenticated>
        <SignupPageContent />
      </RedirectIfAuthenticated>
    </Suspense>
  );
}

function SignupPageContent() {
  return (
    <AuthStagger>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          Create your account
        </h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          A personal login, or the application that opens a school on fluxlearn.
        </p>
      </div>

      <OAuthButtons />
      <OrDivider />

      <Tabs defaultValue="personal">
        <TabsList aria-label="Sign up type">
          <TabsTrigger value="personal">Personal account</TabsTrigger>
          <TabsTrigger value="school">Bring a school</TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <AuthTabFade>
            <div className="space-y-4">
              <div className="border-border/60 bg-muted/40 rounded-md border px-3 py-2.5 text-xs">
                <p className="text-foreground font-medium">For individuals</p>
                <p className="text-muted-foreground mt-0.5">
                  Create your personal fluxlearn account. You can register a
                  school later from your dashboard, or wait for an admin to
                  invite you.
                </p>
              </div>
              <RegisterForm />
            </div>
          </AuthTabFade>
        </TabsContent>

        <TabsContent value="school">
          <AuthTabFade>
            <div className="space-y-4">
              <div className="border-border/60 bg-muted/40 rounded-md border px-3 py-2.5 text-xs">
                <p className="text-foreground font-medium">
                  For institution owners
                </p>
                <p className="text-muted-foreground mt-0.5">
                  Apply to bring your school onto fluxlearn. A fluxlearn admin
                  reviews applications – you&apos;ll get an email once it&apos;s
                  approved.
                </p>
              </div>
              <SignupForm />
            </div>
          </AuthTabFade>
        </TabsContent>
      </Tabs>

      <p className="border-border/60 text-muted-foreground border-t pt-5 text-sm">
        Already have an account?{" "}
        <Link
          href="/login"
          className="text-foreground font-semibold underline-offset-4 hover:underline"
        >
          Log in
        </Link>
      </p>
    </AuthStagger>
  );
}
