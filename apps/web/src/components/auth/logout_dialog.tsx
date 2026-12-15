"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth_provider";

/**
 * Self-contained "log out?" confirmation. It provides its own trigger and owns
 * the open state so it can be dropped into any surface without passing a
 * callback prop across the server/client boundary (functions are not
 * serializable props for client components).
 */
export function LogoutDialog({
  label = "Log out",
  open: controlledOpen,
  onClose,
}: {
  label?: string;
  open?: boolean;
  onClose?: () => void;
}): ReactElement {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const { logout } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (value: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(value);
    if (!value) onClose?.();
  };
  const [pending, setPending] = useState(false);
  const controlled = controlledOpen !== undefined;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      {controlled ? null : (
        <Button
          type="button"
          variant="ghost"
          className="h-11 rounded-full px-4"
          onClick={() => setOpen(true)}
        >
          {label}
        </Button>
      )}
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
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
            onClick={() => setOpen(false)}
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
                  setOpen(false);
                  router.replace("/" as Route);
                })
                .finally(() => setPending(false));
            }}
          >
            {pending ? "Logging out…" : "Log out"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
