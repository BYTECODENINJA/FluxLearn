import type { Metadata } from "next";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { StoryLayout } from "@/components/marketing/story_layout";
import { NOTES, findBySlug } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return NOTES.map((note) => ({ slug: note.slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const note = findBySlug(NOTES, slug);
  if (!note) return { title: "News", robots: { index: false, follow: false } };
  return pageMetadata({
    title: note.title,
    description: note.body,
    path: `/news/${note.slug}`,
  });
}

export default async function NewsDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const note = findBySlug(NOTES, slug);
  if (!note) notFound();

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
      {
        "@type": "ListItem",
        position: 2,
        name: "News",
        item: `${APP_URL}/news`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: note.title,
        item: `${APP_URL}/news/${note.slug}`,
      },
    ],
  };

  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <StoryLayout
        eyebrow={note.date}
        title={note.title}
        lede={note.body}
        image={note.image}
        imageAlt=""
        photo={note.image.endsWith("classroom.jpg")}
        facts={[{ label: "Note", value: note.date }]}
        back={{ href: "/news" as Route, label: "All notes" }}
        cta={{ href: note.related as Route, label: note.relatedLabel }}
        bandTitle="Open the week these notes describe."
        bandBody="An account, a confirmed email, and a school review come before the first class list."
      >
        {note.paragraphs.map((paragraph) => (
          <p key={paragraph} className="text-sm leading-relaxed">
            {paragraph}
          </p>
        ))}
      </StoryLayout>
    </>
  );
}
