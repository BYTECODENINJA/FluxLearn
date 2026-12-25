"use client";

import { useCallback, useEffect, useState } from "react";
import { useHydrated } from "@/hooks/use_hydrated";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { LogoLockup } from "@/components/brand/logo_mark";
import { ThemeToggle } from "@/components/theme_togle";
import { HeaderActions } from "@/components/layout/header_actions";
import { useAuth } from "@/providers/auth_provider";
import { cn } from "@/lib/utils";

const NAV = [
  { label: "Home", href: "/" },
  { label: "Academics", href: "/academics" },
  { label: "Admissions", href: "/admissions" },
  { label: "Events", href: "/events" },
  { label: "Pricing", href: "/pricing" },
  { label: "News", href: "/news" },
  { label: "Contact", href: "/contact" },
] as const;

function navActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = useCallback(
    (next: boolean | ((current: boolean) => boolean)) =>
      setOpenOn((on) => {
        const value = typeof next === "function" ? next(on === pathname) : next;
        return value ? pathname : null;
      }),
    [pathname]
  );
  const mounted = useHydrated();
  const reduce = useReducedMotion();
  const slide = reduce
    ? { duration: 0 }
    : { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);

  return (
    <header className="bg-background/90 supports-backdrop-filter:bg-background/75 sticky top-0 z-40 w-full backdrop-blur">
      <div className="mx-auto grid h-20 w-full max-w-7xl min-w-0 grid-cols-[1fr_auto] items-center gap-3 px-4 sm:px-6 lg:px-8 xl:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="min-w-0" aria-label="fluxlearn home">
          <LogoLockup compact markClassName="size-9" />
        </Link>

        <nav
          className="bg-muted hidden items-center gap-0.5 rounded-full px-1.5 py-1 xl:flex"
          aria-label="Primary"
        >
          {NAV.map((item) => {
            const active = navActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href as Route}
                className={cn(
                  "relative rounded-full px-3 py-1.5 text-sm transition-colors duration-300 ease-in-out",
                  active
                    ? "text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground"
                )}
                aria-current={active ? "page" : undefined}
              >
                {active ? (
                  <motion.span
                    layoutId="site-nav-pill"
                    className="bg-background absolute inset-0 rounded-full shadow-sm"
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { duration: 0.3, ease: "easeInOut" }
                    }
                  />
                ) : null}
                <span className="relative">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center justify-end gap-2">
          <ThemeToggle className="size-10" />
          <HeaderActions />
          <button
            type="button"
            className="border-border hover:bg-muted inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out xl:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </div>

      {mounted
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <div className="fixed inset-0 z-50 xl:hidden">
                  <motion.button
                    type="button"
                    aria-label="Close menu"
                    className="bg-foreground/40 absolute inset-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={slide}
                    onClick={() => setOpen(false)}
                  />
                  <motion.aside
                    id="mobile-nav"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Menu"
                    className="bg-background absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col shadow-xl"
                    initial={{ x: "-100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "-100%" }}
                    transition={slide}
                  >
                    <div className="border-border flex h-16 items-center justify-between border-b px-4">
                      <LogoLockup compact markClassName="size-8" />
                      <button
                        type="button"
                        className="hover:bg-muted inline-flex size-11 items-center justify-center rounded-md transition-colors duration-300 ease-in-out"
                        onClick={() => setOpen(false)}
                      >
                        <X className="size-5" />
                        <span className="sr-only">Close menu</span>
                      </button>
                    </div>
                    <nav
                      className="flex-1 overflow-y-auto px-3 py-4"
                      aria-label="Mobile"
                    >
                      <ul className="flex flex-col gap-1">
                        {NAV.map((item) => {
                          const active = navActive(pathname, item.href);
                          return (
                            <li key={item.href}>
                              <Link
                                href={item.href as Route}
                                className={cn(
                                  "flex h-11 items-center rounded-md px-3 text-sm font-medium",
                                  active
                                    ? "bg-primary/10 text-primary"
                                    : "hover:bg-muted text-foreground transition-colors duration-300 ease-in-out"
                                )}
                                aria-current={active ? "page" : undefined}
                                onClick={() => setOpen(false)}
                              >
                                {item.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </nav>
                    {!loading && !user ? (
                      <div className="border-border flex flex-col gap-2 border-t p-4">
                        <Link
                          href="/login"
                          className="hover:bg-muted flex h-11 items-center justify-center rounded-full border text-sm font-medium transition-colors duration-300 ease-in-out"
                          onClick={() => setOpen(false)}
                        >
                          Log in
                        </Link>
                        <Link
                          href="/signup"
                          className="bg-accent text-accent-foreground flex h-11 items-center justify-center rounded-full text-sm font-semibold"
                          onClick={() => setOpen(false)}
                        >
                          Enrol today
                        </Link>
                      </div>
                    ) : null}
                  </motion.aside>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </header>
  );
}
