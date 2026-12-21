"use client";

import { useSyncedState } from "@/hooks/use_synced_state";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  SYSTEM_FEATURE_FLAG_KEYS,
  type SystemSettingFeatureFlagsInput,
  type SystemFeatureFlagKey,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { DataCard } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";

const FLAG_LABEL: Record<
  SystemFeatureFlagKey,
  { label: string; description: string }
> = {
  googleSignIn: {
    label: "Google sign-in",
    description: "Allow users to sign in with their Google account.",
  },
  selfServiceSignup: {
    label: "Self-service school signup",
    description:
      "Allow anyone to apply to create a school (with super-admin approval).",
  },
  schoolDirectCreate: {
    label: "Direct school creation",
    description:
      "Allow super admins to create schools without the apply/approve flow.",
  },
};

export function FeatureFlagsForm({
  initial,
}: {
  initial: SystemSettingFeatureFlagsInput | undefined;
}) {
  const qc = useQueryClient();
  // Every known flag, seeded from the saved settings.
  const [flags, setFlags] = useSyncedState(initial, (saved) => {
    const start = saved?.flags ?? {};
    const next: Record<string, boolean> = {};
    for (const k of SYSTEM_FEATURE_FLAG_KEYS) next[k] = Boolean(start[k]);
    return next;
  });

  const mutation = useMutation({
    mutationFn: (values: SystemSettingFeatureFlagsInput) =>
      api.patch<SystemSettingFeatureFlagsInput>(
        "/platform/settings/feature_flags",
        values
      ),
    onSuccess: () => {
      toast.success("Feature flags saved.");
      void qc.invalidateQueries({ queryKey: ["platform-settings"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not save."),
  });

  return (
    <DataCard
      title="Feature flags"
      description="Enable or disable platform features. Changes are immediate."
    >
      <ul className="divide-border divide-y">
        {SYSTEM_FEATURE_FLAG_KEYS.map((key) => {
          const def = FLAG_LABEL[key];
          const enabled = Boolean(flags[key]);
          return (
            <li key={key} className="flex items-start gap-4 p-5">
              <div className="flex-1">
                <p className="text-sm font-medium">{def.label}</p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {def.description}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => setFlags((f) => ({ ...f, [key]: !enabled }))}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  enabled ? "bg-primary" : "bg-muted"
                }`}
              >
                <span
                  className={`bg-background inline-block size-5 rounded-full shadow transition-transform ${
                    enabled ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="border-border flex justify-end border-t px-5 py-3">
        <Button
          size="sm"
          onClick={() =>
            mutation.mutate({
              flags: flags as SystemSettingFeatureFlagsInput["flags"],
            })
          }
          disabled={mutation.isPending}
        >
          {mutation.isPending ? "Saving..." : "Save flags"}
        </Button>
      </div>
    </DataCard>
  );
}
