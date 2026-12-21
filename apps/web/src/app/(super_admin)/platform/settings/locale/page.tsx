import type { Metadata } from "next";
import { SettingPage } from "../settings_page";

export const metadata: Metadata = {
  title: "Locale",
  robots: { index: false, follow: false },
};

export default function LocaleSettingsPage() {
  return (
    <SettingPage
      title="Locale"
      description="Default language and currency for schools that have not chosen their own."
      category="locale"
    />
  );
}
