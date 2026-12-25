import { FaqBrowser } from "./faq_browser";
import { FAQ, FAQ_GROUPS } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "FAQ",
  description:
    "fluxlearn answers on opening a school, pricing, the school day, families, records, and live sessions.",
  path: "/faq",
});

const shell = "mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6 lg:px-8";

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    { "@type": "ListItem", position: 2, name: "FAQ", item: `${APP_URL}/faq` },
  ],
};

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
};

export default function FaqPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <JsonLd json={faqLd} />
      <header className={`${shell} py-14 sm:py-16 lg:py-20`}>
        <p className="bg-accent text-accent-foreground inline-flex rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
          FAQ
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl leading-[1.12] font-bold tracking-tight text-balance sm:text-5xl">
          Questions, grouped the way a school asks them
        </h1>
        <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-relaxed text-pretty sm:text-lg">
          Opening a school, the bill, the school day, families, records, and
          live sessions. {FAQ.length} answers in {FAQ_GROUPS.length} groups.
          Search, or pick a group.
        </p>
      </header>
      <section className={`${shell} pb-20`}>
        <FaqBrowser />
      </section>
    </>
  );
}
