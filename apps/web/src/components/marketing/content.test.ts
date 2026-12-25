import { describe, expect, it } from "vitest";
import {
  ACADEMIC_SLUGS,
  COURSES,
  EVENTS,
  FAQ,
  FAQ_GROUPS,
  NOTES,
  PROGRAMS,
  TICKER,
  academicBySlug,
  findBySlug,
} from "./content";

describe("marketing catalog", () => {
  it("keeps a program card for each school band", () => {
    expect(PROGRAMS.map((program) => program.grades)).toEqual([
      "For grades 6–8",
      "For grades K–5",
      "For grades 9–12",
    ]);
  });

  it("points the ticker at real routes", () => {
    expect(TICKER.map((item) => item.href)).toEqual([
      "/signup",
      "/events",
      "/academics",
    ]);
  });

  it("gives every program, course, event, and note its own page", () => {
    const slugs = [
      ...PROGRAMS.map((item) => item.slug),
      ...COURSES.map((item) => item.slug),
      ...EVENTS.map((item) => item.slug),
      ...NOTES.map((item) => item.slug),
    ];
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(ACADEMIC_SLUGS).size).toBe(PROGRAMS.length + COURSES.length);
    expect(academicBySlug("elementary-programs")?.kind).toBe("program");
    const elementary = PROGRAMS.find(
      (program) => program.slug === "elementary-programs"
    );
    expect(elementary?.week.map((part) => part.title)).toEqual([
      "The live hour",
      "The class list",
      "After the hour",
    ]);
    expect(
      COURSES.filter((course) => course.level === elementary?.level).length
    ).toBeGreaterThan(0);
    expect(academicBySlug("art-studio")?.kind).toBe("course");
    expect(academicBySlug("missing")).toBeUndefined();
    expect(findBySlug(EVENTS, "creative-media-studio")?.kind).toBe(
      "Online webinar"
    );
    expect(NOTES.every((note) => note.href === `/news/${note.slug}`)).toBe(
      true
    );
    expect(new Set(NOTES.map((note) => note.related)).size).toBe(NOTES.length);
  });

  it("answers the questions a family asks before enrolling", () => {
    expect(FAQ.map((item) => item.question)).toContain(
      "Is fluxlearn a course shop?"
    );
    expect(FAQ.every((item) => item.answer.length > 40)).toBe(true);
    expect(FAQ_GROUPS.map((group) => group.id)).toContain("pricing");
    expect(FAQ.length).toBe(
      FAQ_GROUPS.reduce((sum, group) => sum + group.items.length, 0)
    );
  });
});
