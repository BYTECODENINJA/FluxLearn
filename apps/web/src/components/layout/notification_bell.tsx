"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { Bell } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api_client";
import { useAuth } from "@/providers/auth_provider";
import { FormDrawer } from "@/components/layout/form_drawer";
import { Button } from "@/components/ui/button";

interface NotificationRow {
  _id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationBell() {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => api.get<{ unread: number }>("/notifications/unread-count"),
    enabled: Boolean(user),
    refetchInterval: 60_000,
    retry: (_count, err) => !(err instanceof ApiError && err.status === 401),
  });
  const latest = useQuery({
    queryKey: ["notifications", "latest"],
    queryFn: () =>
      api.get<{ items: NotificationRow[]; unread: number }>("/notifications", {
        query: { page: 1, pageSize: 20 },
      }),
    enabled: Boolean(user) && open,
  });

  if (loading || !user) return null;
  const unread = data?.unread ?? 0;
  const items = latest.data?.items ?? [];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          unread > 0 ? `${unread} unread notifications` : "Notifications"
        }
        className="border-border text-muted-foreground hover:bg-muted hover:text-foreground relative inline-flex size-10 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out"
      >
        <Bell className="size-4" />
        {unread > 0 ? (
          <span className="bg-primary text-primary-foreground absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      <FormDrawer
        open={open}
        title="Notifications"
        description="The 20 most recent."
        onClose={() => setOpen(false)}
      >
        {latest.isLoading ? (
          <p className="text-muted-foreground text-sm">Loading…</p>
        ) : items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No notifications yet.</p>
        ) : (
          <ul className="divide-border divide-y">
            {items.map((item) => (
              <li key={item._id} className="py-3">
                <p className="text-sm font-medium">{item.title}</p>
                {item.body ? (
                  <p className="text-muted-foreground mt-1 text-sm">
                    {item.body}
                  </p>
                ) : null}
                <p className="text-muted-foreground mt-1 text-xs">
                  {new Date(item.createdAt).toLocaleString()}
                </p>
                {item.link ? (
                  <Link
                    href={item.link as Route}
                    className="text-primary mt-2 inline-flex text-xs underline-offset-4 hover:underline"
                    onClick={() => setOpen(false)}
                  >
                    Open
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <Button asChild className="mt-5 h-11 w-full rounded-xl">
          <Link
            href={"/app/notifications" as Route}
            onClick={() => setOpen(false)}
          >
            View all
          </Link>
        </Button>
      </FormDrawer>
    </>
  );
}
