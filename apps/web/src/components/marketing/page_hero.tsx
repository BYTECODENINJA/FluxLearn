import { FadeUp } from "@/components/motion/fade_up";

export function PageHero({
  eyebrow,
  title,
  lede,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="fluxlearn-drift absolute top-0 -left-20 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_30%,transparent),transparent)]" />
        <div className="fluxlearn-drift-late absolute top-6 right-0 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--accent)_40%,transparent),transparent)]" />
      </div>
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <FadeUp>
          <p className="bg-accent text-accent-foreground inline-flex rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
            {eyebrow}
          </p>
        </FadeUp>
        <FadeUp delay={0.08}>
          <h1 className="mt-4 max-w-3xl text-4xl leading-[1.12] font-bold tracking-tight text-balance sm:text-5xl">
            {title}
          </h1>
        </FadeUp>
        {lede ? (
          <FadeUp delay={0.16}>
            <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-relaxed text-pretty sm:text-lg">
              {lede}
            </p>
          </FadeUp>
        ) : null}
      </div>
    </section>
  );
}
