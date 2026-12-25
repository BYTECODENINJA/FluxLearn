import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { EVENTS } from "@/components/marketing/content";

const TRACK = [...EVENTS, ...EVENTS];

export function SessionCarousel() {
  return (
    <section aria-label="Sessions now booking" className="relative py-8">
      <div className="mx-auto mb-5 flex max-w-7xl items-end justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold tracking-wide uppercase">
          Now booking
        </p>
        <p className="text-muted-foreground hidden text-sm sm:block">
          Classes and workshops you can book
        </p>
      </div>
      <div className="relative overflow-hidden">
        <div
          aria-hidden
          className="from-background pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-linear-to-r to-transparent sm:w-16"
        />
        <div
          aria-hidden
          className="from-background pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-linear-to-l to-transparent sm:w-16"
        />
        <div className="fluxlearn-marquee flex w-max">
          {[0, 1].map((copy) => (
            <ul
              key={copy}
              className="flex shrink-0 gap-4 pr-4"
              aria-hidden={copy === 1}
            >
              {TRACK.map((event, index) => (
                <li
                  key={`${copy}-${event.title}-${index}`}
                  className="w-72 shrink-0 sm:w-80"
                >
                  <Link
                    href={`/events/${event.slug}` as Route}
                    className="bg-card hover:border-primary/40 flex h-full gap-3 rounded-2xl border p-3 shadow-sm transition-colors"
                  >
                    <span
                      className={`relative size-20 shrink-0 overflow-hidden rounded-xl ${event.photo ? "" : "bg-muted"}`}
                    >
                      <Image
                        src={event.image}
                        alt=""
                        fill
                        sizes="80px"
                        className={
                          event.photo ? "object-cover" : "object-contain p-1.5"
                        }
                      />
                    </span>
                    <span className="min-w-0 py-0.5">
                      <span className="line-clamp-2 block text-sm leading-snug font-semibold">
                        {event.title}
                      </span>
                      <span className="text-muted-foreground mt-2 block text-xs">
                        {event.kind}
                        <span className="px-1.5" aria-hidden>
                          ·
                        </span>
                        {event.meta}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
