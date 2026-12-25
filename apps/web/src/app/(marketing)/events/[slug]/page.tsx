import type { Metadata } from "next";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { StoryLayout } from "@/components/marketing/story_layout";
import { EVENTS, findBySlug } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return EVENTS.map((event) => ({ slug: event.slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = findBySlug(EVENTS, slug);
  if (!event)
    return { title: "Event", robots: { index: false, follow: false } };
  return pageMetadata({
    title: event.title,
    description: event.blurb,
    path: `/events/${event.slug}`,
  });
}

export default async function EventDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const event = findBySlug(EVENTS, slug);
  if (!event) notFound();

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
      {
        "@type": "ListItem",
        position: 3,
        name: event.title,
        item: `${APP_URL}/events/${event.slug}`,
      },
    ],
  };

  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <StoryLayout
        eyebrow={event.kind}
        title={event.title}
        lede={event.blurb}
        image={event.image}
        imageAlt={event.title}
        photo={event.photo}
        facts={[
          { label: "When", value: event.when },
          { label: "Format", value: event.kind },
          { label: "Length", value: event.meta },
        ]}
        points={event.points}
        back={{ href: "/events" as Route, label: "All events" }}
        cta={{ href: "/contact" as Route, label: "Join this session" }}
        bandTitle="Want this session on your campus?"
        bandBody="Tell us the grade and the topic. We reply within one business day."
      />
    </>
  );
}
