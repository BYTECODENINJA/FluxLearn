import Link from "next/link";
import { ArrowUpRight, LifeBuoy, Mail, School } from "lucide-react";
import { ContactForm } from "./contact_form";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Contact",
  description:
    "Write to fluxlearn about a school, a family, or support. We reply within one business day.",
  path: "/contact",
});

const CONTACT_EMAIL = "hello@https://fluxlearn.com";
const SUPPORT_EMAIL = "support@https://fluxlearn.com";

const shell = "mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6 lg:px-8";

const REACH = [
  {
    icon: Mail,
    title: "Chat to the team",
    line: "Sales, partnerships, and product questions.",
    action: CONTACT_EMAIL,
    href: `mailto:${CONTACT_EMAIL}`,
  },
  {
    icon: LifeBuoy,
    title: "Support",
    line: "Schools already on Growth or Enterprise.",
    action: SUPPORT_EMAIL,
    href: `mailto:${SUPPORT_EMAIL}`,
  },
  {
    icon: School,
    title: "Admissions",
    line: "Open a school, or ask how a family joins.",
    action: "Read admissions",
    href: "/admissions",
  },
] as const;

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    {
      "@type": "ListItem",
      position: 2,
      name: "Contact",
      item: `${APP_URL}/contact`,
    },
  ],
};

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "fluxlearn",
  url: APP_URL,
  email: CONTACT_EMAIL,
  contactPoint: [
    {
      "@type": "ContactPoint",
      contactType: "sales",
      email: CONTACT_EMAIL,
      availableLanguage: ["en"],
    },
    {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: SUPPORT_EMAIL,
      availableLanguage: ["en"],
    },
  ],
};

export default function ContactPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <JsonLd json={organizationLd} />

      <section className={`${shell} py-14 sm:py-16 lg:py-20`}>
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16">
          <div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
              Contact us
            </h1>
            <p className="text-muted-foreground mt-4 max-w-md text-base leading-relaxed sm:text-lg">
              Our team would like to hear from your school. Send a note, or use
              the address that matches what you need. We reply within one
              business day.
            </p>
            <ul className="mt-10 space-y-8">
              {REACH.map((item) => (
                <li key={item.title} className="flex gap-4">
                  <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-full">
                    <item.icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-semibold">{item.title}</h2>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                      {item.line}
                    </p>
                    <a
                      href={item.href}
                      className="text-primary mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold break-all hover:underline"
                    >
                      {item.action}
                      <ArrowUpRight className="size-4 shrink-0" />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <ContactForm />
        </div>
      </section>

      <section className="border-border border-t">
        <div className={`${shell} py-14 sm:py-16`}>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Where to write
          </h2>
          <p className="text-muted-foreground mt-2 max-w-xl text-sm leading-relaxed">
            fluxlearn does not keep a public office line. Pick the desk that
            matches the question.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {REACH.map((item) => (
              <article
                key={item.title}
                className="bg-card rounded-2xl p-6 shadow-sm"
              >
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {item.line}
                </p>
                <a
                  href={item.href}
                  className="text-primary mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold break-all hover:underline"
                >
                  {item.action}
                  <ArrowUpRight className="size-4 shrink-0" />
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
