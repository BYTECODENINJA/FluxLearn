import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "lucide-react";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { PageHero } from "@/components/marketing/page_hero";
import { EVENTS } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Events",
  description:
    "Live classes and webinars a school can book on fluxlearn - literature, early math, virtual classrooms, and creative media.",
  path: "/events",
});

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    {
      "@type": "ListItem",
      position: 2,
      name: "Events",
      item: `${APP_URL}/events`,
    },
  ],
};

export default function EventsPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <PageHero
        eyebrow="Join school sessions"
        title="Tutorials and webinars"
        lede="Live sessions a school can book. Dates are set with you - these are the formats, not a fixed calendar."
      />

      <section className="mx-auto grid w-full max-w-7xl min-w-0 gap-5 px-4 pb-8 sm:px-6 md:grid-cols-2 lg:px-8">
        {EVENTS.map((event) => (
          <article
            key={event.title}
            className="bg-card grid gap-4 rounded-2xl p-4 shadow-sm sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-5"
          >
            <div
              className={`relative aspect-[3/2] overflow-hidden rounded-xl sm:aspect-square ${event.photo ? "" : "bg-muted"}`}
            >
              <Image
                src={event.image}
                alt=""
                fill
                sizes="176px"
                className={event.photo ? "object-cover" : "object-contain p-2"}
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-semibold">
                <Link
                  href={`/events/${event.slug}` as Route}
                  className="hover:text-primary"
                >
                  {event.title}
                </Link>
              </h2>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {event.blurb}
              </p>
              <p className="text-muted-foreground mt-3 text-xs">
                {event.when}
                <span className="px-2" aria-hidden>
                  ·
                </span>
                {event.kind}
              </p>
              <p className="mt-1 text-sm font-medium">{event.meta}</p>
              <Link
                href={`/events/${event.slug}` as Route}
                className="text-primary mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
              >
                Session detail
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </article>
        ))}
      </section>

      <div className="pt-8">
        <EnrollBand
          title="Want a session on your own campus?"
          body="Tell us the grade and the topic. We reply within one business day."
        />
      </div>
    </>
  );
}
