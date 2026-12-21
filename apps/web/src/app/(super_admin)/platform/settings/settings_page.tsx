import { PageHeader } from "@/components/layout/page_header";
import { SettingsPanel, type SettingsCategory } from "./settings_client";

export function SettingPage({
  title,
  description,
  category,
}: {
  title: string;
  description: string;
  category: SettingsCategory;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <SettingsPanel category={category} />
    </div>
  );
}
