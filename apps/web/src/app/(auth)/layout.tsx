import Link from "next/link";
import type { Metadata } from "next";
import { LogoLockup } from "@/components/brand/logo_mark";
import { FadeUp } from "@/components/motion/fade_up";
import { AuthPreview } from "./auth_motion";

export const metadata: Metadata = {
  // auth surfaces are noindex.
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background min-h-dvh lg:grid lg:grid-cols-2">
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:min-h-dvh lg:px-12 xl:px-16">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6 lg:py-10">
          <FadeUp className="mb-10 w-fit" distance={8} duration={0.35}>
            <Link href="/" className="inline-flex" aria-label="fluxlearn home">
              <LogoLockup markClassName="size-9" />
            </Link>
          </FadeUp>
          {children}
          <p className="text-muted-foreground mt-8 text-xs leading-relaxed">
            By continuing you agree to our{" "}
            <Link
              href="/legal/terms"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/legal/privacy"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>

      <AuthPreview />
    </div>
  );
}
