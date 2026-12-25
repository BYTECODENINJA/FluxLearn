import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME} - Smart education that helps you grow`,
    short_name: APP_NAME,
    description:
      "Interactive classes and a flexible learning experience, with attendance, grades, and fees in one school platform.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#27c4e5",
    icons: [
      { src: "/icon", sizes: "any", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
