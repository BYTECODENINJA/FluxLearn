import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AcademicDetail } from "@/components/marketing/academic_detail";
import { ACADEMIC_SLUGS, academicBySlug } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return ACADEMIC_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const match = academicBySlug(slug);
  if (!match)
    return { title: "Academics", robots: { index: false, follow: false } };
  return pageMetadata({
    title: match.item.title,
    description: match.item.body,
    path: `/academics/${match.item.slug}`,
  });
}

export default async function AcademicDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const match = academicBySlug(slug);
  if (!match) notFound();

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
      {
        "@type": "ListItem",
        position: 2,
        name: "Academics",
        item: `${APP_URL}/academics`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: match.item.title,
        item: `${APP_URL}/academics/${match.item.slug}`,
      },
    ],
  };

  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <AcademicDetail slug={slug} />
    </>
  );
}
