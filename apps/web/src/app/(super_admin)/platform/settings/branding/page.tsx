import type { Metadata } from "next";
import { SettingPage } from "../settings_page";

export const metadata: Metadata = {
  title: "Branding",
  robots: { index: false, follow: false },
};

export default function BrandingSettingsPage() {
  return (
    <SettingPage
      title="Branding"
      description="Name, support address, and logo shown across fluxlearn."
      category="branding"
    />
  );
}
