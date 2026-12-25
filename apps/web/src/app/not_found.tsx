import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "lucide-react";
import { SiteFooter } from "@/components/layout/site_footer";
import { SiteHeader } from "@/components/layout/site_header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/academics", label: "Academics" },
  { href: "/admissions", label: "Admissions" },
  { href: "/contact", label: "Contact" },
] as const;

export default function NotFound() {
  return (
    <div className="flex min-h-dvh w-full min-w-0 flex-col overflow-x-clip">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col justify-center px-4 py-20 sm:px-6">
        <p className="bg-accent text-accent-foreground inline-flex w-fit rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
          404
        </p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          This page is not on the roster
        </h1>
        <p className="text-muted-foreground mt-4 max-w-xl text-base leading-relaxed text-pretty sm:text-lg">
          The address may have changed, or the page was never published. Try one
          of these.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button asChild size="lg" className="h-11">
            <Link href="/">
              Back to home
              <ArrowRight />
            </Link>
          </Button>
          {LINKS.slice(1).map((item) => (
            <Button
              key={item.href}
              asChild
              size="lg"
              variant="outline"
              className="h-11"
            >
              <Link href={item.href as Route}>{item.label}</Link>
            </Button>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
