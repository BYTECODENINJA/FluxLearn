import type { Metadata } from "next";
import { SettingPage } from "../settings_page";

export const metadata: Metadata = {
  title: "Email",
  robots: { index: false, follow: false },
};

export default function EmailSettingsPage() {
  return (
    <SettingPage
      title="Email"
      description="The subjects and bodies fluxlearn uses when it writes to a school."
      category="email_templates"
    />
  );
}
