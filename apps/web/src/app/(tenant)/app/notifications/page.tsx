"use client";

import Link from "next/link";
import type { Route } from "next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";

interface NotificationRow {
  _id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationsResponse {
  items: NotificationRow[];
  unread: number;
}

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<NotificationsResponse>("/notifications"),
  });

  const markAll = useMutation({
    mutationFn: () =>
      api.post<{ modified: number }>("/notifications/mark-all-read"),
    onSuccess: (res) => {
      toast.success(
        res.modified > 0
          ? `Marked ${res.modified} as read.`
          : "Already up to date."
      );
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({
        queryKey: ["notifications", "unread-count"],
      });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not mark all read."
      ),
  });

  const markOne = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({
        queryKey: ["notifications", "unread-count"],
      });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={
          data
            ? data.unread > 0
              ? `${data.unread} unread`
              : "All caught up."
            : "Your inbox."
        }
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => markAll.mutate()}
          disabled={markAll.isPending || (data?.unread ?? 0) === 0}
        >
          {markAll.isPending ? "Marking…" : "Mark all read"}
        </Button>
      </PageHeader>

      <DataCard>
        {isLoading ? (
          <div className="text-muted-foreground p-5 text-sm">Loading…</div>
        ) : (data?.items ?? []).length === 0 ? (
          <EmptyState
            title="No notifications yet"
            description="We'll let you know when something needs your attention."
          />
        ) : (
          <ul className="divide-border divide-y">
            {data!.items.map((n) => (
              <li
                key={n._id}
                className={`flex items-start gap-3 px-5 py-4 ${n.readAt ? "" : "bg-primary/[0.03]"}`}
              >
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-primary"}`}
                  aria-hidden
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="text-sm font-medium">{n.title}</p>
                    <span className="text-muted-foreground text-xs">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {n.body ? (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {n.body}
                    </p>
                  ) : null}
                  <div className="mt-2 flex items-center gap-3 text-xs">
                    {n.link ? (
                      <Link
                        href={n.link as Route}
                        className="text-primary underline-offset-4 hover:underline"
                        onClick={() => !n.readAt && markOne.mutate(n._id)}
                      >
                        Open
                      </Link>
                    ) : null}
                    {!n.readAt ? (
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                        onClick={() => markOne.mutate(n._id)}
                      >
                        Mark read
                      </button>
                    ) : null}
                    <span className="text-muted-foreground capitalize">
                      {n.type.replace(".", " · ")}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DataCard>
    </div>
  );
}
