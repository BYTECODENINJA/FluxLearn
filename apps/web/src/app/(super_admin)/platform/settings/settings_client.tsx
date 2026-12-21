"use client";

import { useQuery } from "@tanstack/react-query";
import type { SystemEmailTemplateKey } from "@fluxlearn/validation/admin";
import { api } from "@/lib/api_client";
import { BrandingForm } from "./branding_form";
import { LocaleForm } from "./locale_form";
import { EmailTemplatesForm } from "./email_templates_form";
import { FeatureFlagsForm } from "./feature_flags_form";

export type SettingsCategory =
  "branding" | "locale" | "email_templates" | "feature_flags";

export interface AllSettingsResponse {
  branding: {
    platformName: string;
    supportEmail: string;
    logoUrl: string | null;
  };
  locale: { defaultLocale: string; defaultCurrency: string };
  email_templates: {
    templates: { key: SystemEmailTemplateKey; subject: string; body: string }[];
  };
  feature_flags: { flags: Record<string, boolean> };
}

export function SettingsPanel({ category }: { category: SettingsCategory }) {
  const { data, isLoading } = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => api.get<AllSettingsResponse>("/platform/settings"),
  });

  if (isLoading) return <Skeleton />;
  if (category === "branding") return <BrandingForm initial={data?.branding} />;
  if (category === "locale") return <LocaleForm initial={data?.locale} />;
  if (category === "email_templates")
    return <EmailTemplatesForm initial={data?.email_templates} />;
  return <FeatureFlagsForm initial={data?.feature_flags} />;
}

function Skeleton() {
  return (
    <div className="space-y-3 p-4">
      <div className="bg-muted h-8 w-1/3 animate-pulse rounded" />
      <div className="bg-muted h-10 w-full animate-pulse rounded" />
      <div className="bg-muted h-10 w-full animate-pulse rounded" />
    </div>
  );
}
