import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHero } from "@/components/marketing/page_hero";
import { NOTES } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";
import { type Route } from "next";

export const metadata = pageMetadata({
  title: "News",
  description:
    "Notes for school teams opening fluxlearn - the first week, pricing, and how families follow the school day.",
  path: "/news",
});

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    { "@type": "ListItem", position: 2, name: "News", item: `${APP_URL}/news` },
  ],
};

export default function NewsPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <PageHero
        eyebrow="From the journal"
        title="Latest notes for school teams"
        lede="Short guides for the people opening a school on fluxlearn. Each note leads to the page it describes."
      />

      <section className="mx-auto grid w-full max-w-7xl min-w-0 gap-5 px-4 pb-20 sm:grid-cols-2 sm:px-6 lg:px-8">
        {NOTES.map((note) => (
          <article
            key={note.title}
            className="bg-card overflow-hidden rounded-2xl shadow-sm"
          >
            <div className="bg-muted relative aspect-[16/9]">
              <Image
                src={note.image}
                alt=""
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className={
                  note.image.endsWith("classroom.jpg")
                    ? "object-cover"
                    : "object-contain p-6"
                }
              />
            </div>
            <div className="p-6">
              <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                {note.date}
              </p>
              <h2 className="mt-3 text-xl font-semibold">
                <Link href={note.href as Route} className="hover:text-primary">
                  {note.title}
                </Link>
              </h2>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {note.body}
              </p>
              <Link
                href={note.href as Route}
                className="text-primary mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
              >
                Continue reading
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
