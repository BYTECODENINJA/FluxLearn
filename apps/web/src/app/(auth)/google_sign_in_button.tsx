"use client";

import { useOrigin } from "@/hooks/use_hydrated";

import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { env } from "@/lib/env";
import { safeNextPath } from "@/lib/safe_next";

const OAUTH_ERRORS: Record<string, string> = {
  oauth_unconfigured:
    "That sign-in method is not configured yet. Add the OAuth keys in test.env.",
  oauth_denied: "The sign-in was cancelled or rejected. Try again.",
  oauth_email:
    "Allow the provider to share your email address, then try again.",
  oauth_state: "That sign-in expired. Start it again.",
};

function oauthHref(
  provider: "google" | "facebook",
  next: string | null,
  origin: string
): string {
  const query = new URLSearchParams();
  const safe = safeNextPath(next);
  if (safe) query.set("next", safe);
  if (origin) query.set("origin", origin);
  const qs = query.toString();
  return `${env.API_BASE_URL}/auth/oauth/${provider}${qs ? `?${qs}` : ""}`;
}

export function OAuthButtons() {
  const params = useSearchParams();
  const reason = params.get("error");
  const message = reason ? OAUTH_ERRORS[reason] : null;
  const next = params.get("next");
  const origin = useOrigin();
  return (
    <div className="space-y-3">
      {message ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-xl border px-3 py-2 text-sm"
        >
          {message}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Button asChild variant="outline" className="h-11 w-full rounded-xl">
          <a href={oauthHref("google", next, origin)}>
            <GoogleMark aria-hidden />
            Google
          </a>
        </Button>
        <Button asChild variant="outline" className="h-11 w-full rounded-xl">
          <a href={oauthHref("facebook", next, origin)}>
            <FacebookMark aria-hidden />
            Facebook
          </a>
        </Button>
      </div>
    </div>
  );
}

function GoogleMark(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" {...props}>
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.258c-.806.54-1.836.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
      />
    </svg>
  );
}

function FacebookMark(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden {...props}>
      <path
        fill="#1877F2"
        d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.95.93-1.95 1.89v2.26h3.32l-.53 3.49h-2.79V24C19.61 23.09 24 18.1 24 12.07z"
      />
    </svg>
  );
}

function OrDivider() {
  return (
    <div className="flex items-center gap-3" role="separator" aria-hidden>
      <span className="bg-border h-px flex-1" />
      <span className="text-muted-foreground text-xs tracking-wide uppercase">
        or
      </span>
      <span className="bg-border h-px flex-1" />
    </div>
  );
}

export { OrDivider };
