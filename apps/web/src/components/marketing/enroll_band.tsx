import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Route } from "next";

import { Button } from "@/components/ui/button";
import { FadeUp } from "@/components/motion/fade_up";

export function EnrollBand({ title, body }: { title: string; body: string }) {
  return (
    <section className="mx-auto w-full max-w-7xl min-w-0 px-4 pb-16 sm:px-6 lg:px-8">
      <div className="relative min-h-72 w-full min-w-0 overflow-hidden rounded-2xl">
        <Image
          src="/marketing/hero.jpg"
          alt=""
          fill
          sizes="(min-width: 1280px) 1200px, 100vw"
          className="fluxlearn-kenburns object-cover object-[70%_center]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(105deg,var(--indigo-deep)_0%,color-mix(in_oklch,var(--indigo-deep)_78%,transparent)_48%,color-mix(in_oklch,var(--indigo-deep)_28%,transparent)_100%)]"
        />
        <FadeUp
          trigger="in-view"
          className="relative max-w-xl px-6 py-14 text-white sm:px-12 sm:py-16"
        >
          <p className="text-sm font-medium text-white/80">
            The classroom of the future
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {title}
          </h2>
          <p className="mt-4 text-white/85">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-11">
              <Link href="/signup">
                Apply now
                <ArrowRight />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="hover:bg-accent hover:text-accent-foreground h-11 border-white bg-transparent text-white"
            >
              <Link href={"/contact" as Route}>Talk to the school</Link>
            </Button>
          </div>
        </FadeUp>
      </div>
    </section>
  );
}
