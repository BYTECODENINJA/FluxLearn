import { HomePage as SchoolHome } from "@/components/marketing/home";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, APP_NAME } from "@/lib/seo";

export default function HomePage() {
  const websiteLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: APP_NAME,
    url: APP_URL,
  };

  return (
    <>
      <JsonLd json={websiteLd} />
      <SchoolHome />
    </>
  );
}
