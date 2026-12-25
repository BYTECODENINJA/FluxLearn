import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { PageHero } from "@/components/marketing/page_hero";

export function StoryLayout({
  eyebrow,
  title,
  lede,
  image,
  imageAlt,
  photo,
  facts,
  points,
  children,
  back,
  cta,
  bandTitle,
  bandBody,
}: {
  eyebrow: string;
  title: string;
  lede: string;
  image: string;
  imageAlt: string;
  photo: boolean;
  facts: { label: string; value: string }[];
  points?: readonly string[];
  children?: ReactNode;
  back: { href: Route; label: string };
  cta?: { href: Route; label: string };
  bandTitle: string;
  bandBody: string;
}) {
  return (
    <>
      <PageHero eyebrow={eyebrow} title={title} lede={lede} />
      <section className="mx-auto grid w-full max-w-7xl min-w-0 gap-8 px-4 pb-4 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:px-8">
        <div className="bg-muted relative aspect-[4/3] overflow-hidden rounded-2xl">
          <Image
            src={image}
            alt={imageAlt}
            fill
            sizes="(min-width: 1024px) 46vw, 100vw"
            className={photo ? "object-cover" : "object-contain p-6"}
            priority
          />
        </div>
        <div className="bg-card min-w-0 rounded-2xl p-6 shadow-sm sm:p-8">
          {facts.length > 0 ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-0">
                  <dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                    {fact.label}
                  </dt>
                  <dd className="mt-1 text-sm font-medium">{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {points && points.length > 0 ? (
            <ul className="mt-6 space-y-3">
              {points.map((point) => (
                <li key={point} className="flex gap-3 text-sm leading-relaxed">
                  <span
                    className="bg-primary mt-2 size-1.5 shrink-0 rounded-full"
                    aria-hidden
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {children ? <div className="mt-6 space-y-4">{children}</div> : null}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {cta ? (
              <Button asChild size="lg" className="h-11">
                <Link href={cta.href}>
                  {cta.label}
                  <ArrowRight />
                </Link>
              </Button>
            ) : null}
            <Button asChild size="lg" variant="outline" className="h-11">
              <Link href={back.href}>
                <ArrowLeft />
                {back.label}
              </Link>
            </Button>
          </div>
        </div>
      </section>
      <div className="pt-8">
        <EnrollBand title={bandTitle} body={bandBody} />
      </div>
    </>
  );
}
