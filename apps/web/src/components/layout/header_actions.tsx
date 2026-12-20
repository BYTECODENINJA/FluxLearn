"use client";

import Link from "next/link";
import { useAuth } from "@/providers/auth_provider";
import { ProfileMenu, useNavGroups } from "@/components/layout/dashboard_shell";
import { Button } from "@/components/ui/button";

const actionBtn =
  "h-10 shrink-0 rounded-full px-4 text-sm transition-colors duration-300 ease-in-out";

export function HeaderActions() {
  const { user, loading } = useAuth();
  const groups = useNavGroups();

  if (loading) {
    return <div className="size-10" aria-hidden />;
  }

  if (user) {
    return <ProfileMenu groups={groups} />;
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        asChild
        variant="outline"
        className={`${actionBtn} hidden px-6 sm:inline-flex`}
      >
        <Link href="/login">Log in</Link>
      </Button>
      <Button
        asChild
        className={`${actionBtn} bg-accent text-accent-foreground hover:bg-primary hover:text-primary-foreground px-6`}
      >
        <Link href="/signup">Enrol</Link>
      </Button>
    </div>
  );
}
