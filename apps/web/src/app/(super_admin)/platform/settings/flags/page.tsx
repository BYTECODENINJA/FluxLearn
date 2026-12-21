import type { Metadata } from "next";
import { SettingPage } from "../settings_page";

export const metadata: Metadata = {
  title: "Feature flags",
  robots: { index: false, follow: false },
};

export default function FlagSettingsPage() {
  return (
    <SettingPage
      title="Feature flags"
      description="Switches that apply to every school on the platform."
      category="feature_flags"
    />
  );
}
