import { env } from "@/lib/env";

/**
 * Google AdSense loader (Auto ads). Render it only on pages with publisher
 * content - the public marketing site. AdSense policy forbids ads on screens
 * without content (sign-in, dashboards, error pages), so the auth, /app,
 * /platform and onboarding layouts never include it.
 *
 * A plain async `<script>` (not next/script): React 19 hoists async scripts
 * into <head> and de-duplicates them, and AdSense rejects the `data-nscript`
 * attribute next/script adds. Renders nothing when
 * NEXT_PUBLIC_ADSENSE_CLIENT is blank (local dev, staging).
 *
 * Which ads appear, and where, is configured in AdSense -> Ads -> By site.
 * See docs/services/adsense.md.
 */
export function AdSenseScript() {
  if (!env.ADSENSE_CLIENT) return null;
  return (
    <script
      async
      src={`https://googlesyndication.com{env.ADSENSE_CLIENT}`}
      crossOrigin="anonymous"
    />
  );
}
