"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth_provider";

export function LogoutDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="bg-card text-foreground backdrop:bg-foreground/40 fixed top-1/2 left-1/2 m-0 w-[min(100%-2rem,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border p-6 shadow-lg"
    >
      <h2 className="text-lg font-semibold">Log out?</h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        You will leave this session. Sign in again to open the school or the
        platform.
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full px-4"
          onClick={onClose}
          disabled={pending}
        >
          Stay signed in
        </Button>
        <Button
          type="button"
          className="h-11 rounded-full px-4"
          disabled={pending}
          onClick={() => {
            setPending(true);
            void logout()
              .then(() => {
                onClose();
                router.replace("/" as Route);
              })
              .finally(() => setPending(false));
          }}
        >
          {pending ? "Logging out…" : "Log out"}
        </Button>
      </div>
    </dialog>
  );
}
