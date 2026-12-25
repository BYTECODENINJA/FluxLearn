import { SiteHeader } from "@/components/layout/site_header";
import { SiteFooter } from "@/components/layout/site_footer";
import { AdSenseScript } from "@/components/seo/adsense";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh w-full min-w-0 flex-col overflow-x-clip">
      {/* Ads only on the public marketing pages (AdSense Auto ads). */}
      <AdSenseScript />
      <SiteHeader />
      <main className="min-w-0 flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
