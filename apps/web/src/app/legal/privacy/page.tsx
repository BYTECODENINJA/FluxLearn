import type { Metadata } from "next";
import type { ReactElement } from "react";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How fluxlearn collects, uses, and protects your data.",
};

export default function PrivacyPage(): ReactElement {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <Link
        href="/"
        className="text-muted-foreground hover:text-foreground text-sm underline-offset-4 hover:underline"
      >
        ← Back to home
      </Link>
      <h1 className="mt-6 font-serif text-4xl font-bold tracking-tight">
        Privacy Policy
      </h1>
      <p className="text-muted-foreground mt-4 text-lg">
        Our full privacy policy is being finalized and will be published here
        shortly.
      </p>
      <p className="text-muted-foreground mt-6 text-sm leading-relaxed">
        Until then, if you have a question about how your data is handled,
        please contact your school administrator or reach out to our support
        team.
      </p>
    </main>
  );
}
