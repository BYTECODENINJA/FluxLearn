import type { MetadataRoute } from "next";
import { ACADEMIC_SLUGS, EVENTS, NOTES } from "@/components/marketing/content";
import { APP_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const page = (
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
    priority: number
  ): MetadataRoute.Sitemap[number] => ({
    url: `${APP_URL}${path}`,
    lastModified: now,
    changeFrequency,
    priority,
  });

  return [
    page("/", "weekly", 1),
    page("/academics", "monthly", 0.8),
    page("/features", "monthly", 0.7),
    page("/admissions", "monthly", 0.8),
    page("/events", "weekly", 0.7),
    page("/news", "weekly", 0.6),
    page("/pricing", "monthly", 0.8),
    page("/faq", "monthly", 0.5),
    page("/about", "monthly", 0.7),
    page("/contact", "yearly", 0.4),
    page("/legal/terms", "yearly", 0.2),
    page("/legal/privacy", "yearly", 0.2),
    ...ACADEMIC_SLUGS.map((slug) => page(`/academics/${slug}`, "monthly", 0.5)),
    ...EVENTS.map((event) => page(`/events/${event.slug}`, "weekly", 0.5)),
    ...NOTES.map((note) => page(`/news/${note.slug}`, "monthly", 0.4)),
  ];
}
