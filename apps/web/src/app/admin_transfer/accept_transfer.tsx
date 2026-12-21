"use client";

// Landing page for the admin-transfer email. The nominee signs in
// (RequireRole sends them through /login and back), sees which school is on
// offer, and accepts. The token is single-use and expires after
// ADMIN_TRANSFER_TTL_HOURS (24 by default).

import Link from "next/link";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api_client";
import { errorMessage } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/providers/auth_provider";
import { RequireRole } from "@/components/auth/require_role";
import { LogoMark } from "@/components/brand/logo_mark";
import { Button } from "@/components/ui/button";

interface Preview {
  forYou: boolean;
  schoolName: string | null;
  fromName: string | null;
  expiresAt: string;
}

export function AcceptTransfer() {
  return (
    <RequireRole
      allow={[
        "school_admin",
        "principal",
        "vice_principal",
        "teacher",
        "accountant",
        "student",
        "parent",
        "staff",
        "user",
      ]}
      forbiddenRedirect="/platform"
    >
      <Card />
    </RequireRole>
  );
}

function Card() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const { user, refresh } = useAuth();
  const preview = useQuery({
    queryKey: ["admin-transfer", token],
    queryFn: () => api.post<Preview>("/admin-transfer/preview", { token }),
    enabled: token.length > 0,
    retry: false,
  });
  const accept = useMutation({
    mutationFn: () =>
      api.post<{ schoolId: string }>("/admin-transfer/accept", { token }),
    onSuccess: async () => {
      toast.success("You are now the school admin.");
      // Re-sign the session so the new role and permissions apply.
      await api.post("/auth/refresh").catch(() => undefined);
      await refresh();
      router.replace("/app" as Route);
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The transfer could not be completed.")),
  });

  const p = preview.data;
  let body: React.ReactNode;
  if (!token) {
    body = (
      <Message
        title="This link is incomplete"
        text="Open the link from your email again."
      />
    );
  } else if (preview.isLoading) {
    body = (
      <div
        className="bg-muted h-24 animate-pulse rounded-xl"
        aria-busy="true"
      />
    );
  } else if (preview.isError) {
    body = (
      <Message
        title="This link can't be used"
        text={
          errorMessage(
            preview.error,
            "It may have expired or already been used."
          ) + " Ask the current admin to send a new one."
        }
      />
    );
  } else if (p && !p.forYou) {
    body = (
      <Message
        title="This transfer is for someone else"
        text={`You're signed in as ${user?.email ?? "another account"}. Sign in with the account the email was sent to.`}
      />
    );
  } else if (p) {
    body = (
      <div className="space-y-5">
        <p className="text-sm leading-relaxed">
          {p.fromName ?? "The current admin"} has nominated you as the admin of{" "}
          <strong>{p.schoolName ?? "your school"}</strong>. As admin you manage
          every part of the school, including billing and roles.{" "}
          {p.fromName ?? "They"} will lose the admin role when you accept.
        </p>
        <p className="text-muted-foreground text-xs">
          This link expires {formatDate(p.expiresAt)}.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            onClick={() => accept.mutate()}
            disabled={accept.isPending}
            className="sm:flex-1"
          >
            <ShieldCheck />{" "}
            {accept.isPending ? "Accepting..." : "Accept admin role"}
          </Button>
          <Button asChild variant="outline" className="sm:flex-1">
            <Link href={"/app" as Route}>Not now</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <section className="bg-card w-full max-w-md space-y-6 rounded-2xl border p-6 shadow-sm sm:p-8">
      <div className="flex items-center gap-2">
        <LogoMark className="size-8" />
        <span className="font-semibold">fluxlearn</span>
      </div>
      <h1 className="text-xl font-semibold tracking-tight">
        Accept the admin role
      </h1>
      {body}
    </section>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="space-y-3" role="status">
      <p className="font-medium">{title}</p>
      <p className="text-muted-foreground text-sm">{text}</p>
      <Button asChild variant="outline" size="sm">
        <Link href={"/app" as Route}>Go to my dashboard</Link>
      </Button>
    </div>
  );
}
