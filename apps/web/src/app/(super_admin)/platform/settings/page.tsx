import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { Coins, Flag, Mail, Palette } from "lucide-react";
import { PageHeader } from "@/components/layout/page_header";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

const AREAS = [
  {
    href: "/platform/settings/branding" as Route,
    title: "Branding",
    body: "Platform name, support email, and logo.",
    icon: Palette,
  },
  {
    href: "/platform/settings/locale" as Route,
    title: "Locale",
    body: "Default language and currency for new schools.",
    icon: Coins,
  },
  {
    href: "/platform/settings/email" as Route,
    title: "Email",
    body: "Subjects and bodies for the messages fluxlearn sends.",
    icon: Mail,
  },
  {
    href: "/platform/settings/flags" as Route,
    title: "Feature flags",
    body: "Turn platform features on or off for every school.",
    icon: Flag,
  },
];

export default function PlatformSettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Platform-wide configuration. Each area has its own page, the same way the school admin keeps one job per screen."
      />
      <ul className="grid gap-4 sm:grid-cols-2">
        {AREAS.map((area) => (
          <li key={area.href}>
            <Link
              href={area.href}
              className="bg-card hover:border-primary/40 flex h-full items-start gap-4 rounded-2xl border p-5 shadow-sm transition-colors"
            >
              <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
                <area.icon className="size-5" />
              </span>
              <span>
                <span className="block text-sm font-medium">{area.title}</span>
                <span className="text-muted-foreground mt-1 block text-sm">
                  {area.body}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
