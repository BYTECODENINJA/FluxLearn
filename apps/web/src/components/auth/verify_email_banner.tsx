"use client";

import { useState } from "react";
import { Mail, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/providers/auth_provider";
import { api, ApiError } from "@/lib/api_client";
import { Button } from "@/components/ui/button";

// Inline banner shown above any page when the signed-in user hasn't verified
// their email yet. Dismissable for the current page view only - does not
// persist; it'll come back on the next render so the user can't forever hide
// the prompt. Backed by POST /auth/verify-email/resend.
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);

  // Email verification disabled in development.
  if (process.env.NODE_ENV !== "production") return null;
  if (!user || user.emailVerifiedAt || dismissed) return null;

  async function resend() {
    setSending(true);
    try {
      await api.post("/auth/verify-email/resend");
      toast.success(
        `Verification email sent to ${user?.email ?? "your inbox"}.`
      );
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Couldn't send verification email."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="status"
      className="border-border/60 flex flex-col gap-3 rounded-lg border bg-[color-mix(in_oklch,var(--warning)_12%,transparent)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <span className="text-foreground grid size-8 shrink-0 place-items-center rounded-md bg-[color-mix(in_oklch,var(--warning)_20%,transparent)]">
          <Mail aria-hidden className="size-4" />
        </span>
        <div>
          <p className="text-sm font-medium">Verify your email address</p>
          <p className="text-muted-foreground text-xs">
            We sent a link to{" "}
            <span className="text-foreground font-mono">{user.email}</span>.
            Open it to confirm your account.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:shrink-0">
        <Button
          size="sm"
          variant="outline"
          onClick={() => void resend()}
          disabled={sending}
        >
          {sending ? "Sending…" : "Resend link"}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Dismiss"
          onClick={() => setDismissed(true)}
        >
          <X aria-hidden className="size-4" />
        </Button>
      </div>
    </div>
  );
}
