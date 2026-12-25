import Link from "next/link";
import type { Route } from "next";
import { ArrowUpRight, Mail } from "lucide-react";
import { LogoLockup } from "@/components/brand/logo_mark";
import { Button } from "@/components/ui/button";

const COLUMNS = [
  {
    title: "School",
    links: [
      { label: "Our school", href: "/about" },
      { label: "Academics", href: "/academics" },
      { label: "Admissions", href: "/admissions" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Campus",
    links: [
      { label: "Events", href: "/events" },
      { label: "News", href: "/news" },
      { label: "FAQ", href: "/faq" },
      { label: "Enrol today", href: "/signup" },
      { label: "Log in", href: "/login" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Terms", href: "/legal/terms" },
      { label: "Privacy", href: "/legal/privacy" },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="bg-[color-mix(in_oklch,var(--primary)_7%,var(--background))]">
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 pt-16 sm:px-6 lg:px-8">
        <div className="bg-indigo-deep relative overflow-hidden rounded-3xl px-6 py-12 text-white sm:px-10 sm:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 right-[-10%] h-72 w-[36rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_55%,transparent),transparent)]"
          />
          <div className="relative max-w-xl">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl sm:leading-[1.1]">
              Learn. Dream.
              <br />
              Succeed.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-white/75 sm:text-base">
              Interactive classes, attendance, and fees in one school day. Tell
              us about your campus and we will write back within one business
              day.
            </p>
            <Button
              asChild
              size="lg"
              className="bg-background text-foreground hover:bg-accent hover:text-accent-foreground mt-8 h-11 rounded-full px-6"
            >
              <Link href="/signup">
                Get started
                <ArrowUpRight />
              </Link>
            </Button>
          </div>
        </div>

        <div className="bg-card border-border relative z-10 -mt-8 rounded-3xl border px-5 py-8 shadow-sm sm:-mt-10 sm:px-8 sm:py-10">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] lg:gap-12">
            <div>
              <LogoLockup markClassName="size-10" />
              <p className="mt-6 text-2xl font-semibold tracking-tight">
                The school day, in one place.
              </p>
              <Button asChild size="lg" className="mt-6 h-11 rounded-full px-5">
                <Link href={"/contact" as Route}>
                  Get in touch
                  <ArrowUpRight />
                </Link>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
              {COLUMNS.map((column) => (
                <div key={column.title} className="min-w-0">
                  <h2 className="text-sm font-semibold">{column.title}</h2>
                  <ul className="mt-3 space-y-2.5 text-sm">
                    {column.links.map((link) => (
                      <li key={link.label}>
                        <Link
                          href={link.href as Route}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">Connect</h2>
                <ul className="mt-3 space-y-2.5 text-sm">
                  <li>
                    <a
                      href="mailto:hello@fluxlearn.com"
                      className="text-muted-foreground hover:text-foreground inline-flex items-start gap-2 break-words"
                    >
                      <Mail className="size-4 shrink-0" aria-hidden />
                      hello@fluxlearn.com
                    </a>
                  </li>
                  <li>
                    <a
                      href="mailto:support@fluxlearn.com"
                      className="text-muted-foreground hover:text-foreground inline-flex items-start gap-2 break-words"
                    >
                      <Mail className="size-4 shrink-0" aria-hidden />
                      support@fluxlearn.com
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-border text-muted-foreground mt-10 flex flex-col gap-3 border-t pt-5 text-xs sm:flex-row sm:items-center sm:justify-between">
            <p className="flex flex-wrap gap-x-4 gap-y-2">
              <Link href="/legal/privacy" className="hover:text-foreground">
                Privacy
              </Link>
              <Link href="/legal/terms" className="hover:text-foreground">
                Terms
              </Link>
              <Link
                href={"/contact" as Route}
                className="hover:text-foreground"
              >
                Contact
              </Link>
            </p>
            <p>© {new Date().getFullYear()} fluxlearn. All rights reserved.</p>
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-5xl space-y-1.5 pb-8" aria-hidden>
          <div className="bg-indigo-deep h-px opacity-80" />
          <div className="bg-indigo-deep h-px opacity-50" />
          <div className="bg-indigo-deep h-px opacity-30" />
          <div className="bg-indigo-deep h-px opacity-15" />
        </div>
      </div>
    </footer>
  );
}
