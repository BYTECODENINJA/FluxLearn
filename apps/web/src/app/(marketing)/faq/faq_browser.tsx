"use client";

import { useMemo, useState } from "react";
import { useLocationHash } from "@/hooks/use_hydrated";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, Search } from "lucide-react";
import { FAQ_GROUPS } from "@/components/marketing/content";
import { Input } from "@/components/ui/input";
import { type Route } from "next";

const EASE = [0.22, 1, 0.36, 1] as const;

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const duration = reduce ? 0 : 0.32;

  return (
    <div className="bg-card rounded-2xl px-5 shadow-sm">
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-4 py-4 text-left font-semibold"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {question}
        <motion.span
          aria-hidden
          className="text-muted-foreground grid size-4 shrink-0 place-items-center"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration, ease: EASE }}
        >
          <ChevronDown className="size-4" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="answer"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration, ease: EASE }}
            className="overflow-hidden"
          >
            <p className="text-muted-foreground pb-5 text-sm leading-relaxed">
              {answer}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function FaqBrowser() {
  // A deep link (#group) picks the opening tab; a click overrides it.
  const hash = useLocationHash();
  const [picked, setActive] = useState<
    (typeof FAQ_GROUPS)[number]["id"] | null
  >(null);
  const active =
    picked ??
    FAQ_GROUPS.find((group) => group.id === hash)?.id ??
    FAQ_GROUPS[0]?.id ??
    "opening";
  const [query, setQuery] = useState("");

  function choose(id: (typeof FAQ_GROUPS)[number]["id"]) {
    setActive(id);
    setQuery("");
    window.history.replaceState(null, "", `#${id}`);
  }

  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const source = needle
      ? FAQ_GROUPS.map((group) => ({
          ...group,
          items: group.items.filter(
            (item) =>
              item.question.toLowerCase().includes(needle) ||
              item.answer.toLowerCase().includes(needle)
          ),
        })).filter((group) => group.items.length > 0)
      : FAQ_GROUPS.filter((group) => group.id === active);
    return source;
  }, [active, needle]);

  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[16rem_minmax(0,1fr)_18rem]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <label className="relative block">
          <span className="sr-only">Search questions</span>
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search questions"
            className="bg-card h-11 rounded-xl pr-3 pl-10 shadow-sm md:h-11"
          />
        </label>
        <nav
          aria-label="Question groups"
          className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible"
        >
          {FAQ_GROUPS.map((group) => {
            const selected = !needle && group.id === active;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => choose(group.id)}
                aria-current={selected ? "true" : undefined}
                className={
                  "h-11 shrink-0 rounded-full px-4 text-left text-sm font-medium lg:w-full lg:rounded-xl " +
                  (selected
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-foreground hover:bg-muted shadow-sm")
                }
              >
                {group.title}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-8 min-w-0 lg:mt-0">
        {groups.length === 0 ? (
          <div className="bg-card rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-semibold">
              Nothing matches that search
            </h2>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              Try a shorter word, or write to the team and name the school day
              you are stuck on.
            </p>
            <Link
              href={"/contact" as Route}
              className="text-primary mt-4 inline-flex min-h-11 items-center text-sm font-semibold hover:underline"
            >
              Contact the team
            </Link>
          </div>
        ) : (
          <div className="space-y-16">
            {groups.map((group) => (
              <section key={group.id} id={group.id} className="scroll-mt-24">
                <h2 className="text-2xl font-semibold tracking-tight">
                  {group.title}
                </h2>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {group.lede}
                </p>
                <div className="mt-4 space-y-3">
                  {group.items.map((item) => (
                    <FaqItem
                      key={item.question}
                      question={item.question}
                      answer={item.answer}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <aside className="mt-10 lg:col-span-2 xl:col-span-1 xl:mt-0">
        <div className="bg-card rounded-2xl p-6 shadow-sm xl:sticky xl:top-24">
          <p className="text-primary text-xs font-semibold tracking-wide uppercase">
            Still unsure
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">
            Ask about your roster
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            Name the grade band and whether you are opening a school or joining
            one. We reply within one business day.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href={"/contact" as Route}
              className="bg-primary text-primary-foreground inline-flex h-11 items-center justify-center rounded-full text-sm font-semibold"
            >
              Write to the team
            </Link>
            <Link
              href={"/admissions" as Route}
              className="border-border inline-flex h-11 items-center justify-center rounded-full border text-sm font-semibold"
            >
              Read admissions
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
