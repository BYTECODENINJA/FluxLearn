"use client";

// The entry list shared by the school and platform audit logs: loading,
// error (with retry), empty, and each entry's before/after changes.

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { auditChanges, formatAuditValue } from "@/lib/audit_diff";
import { EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface AuditRow {
  _id: string;
  action: string;
  resource: string;
  resourceId: string | null;
  schoolId?: string | null;
  actorRoleAtTime: string;
  metadata?: Record<string, unknown> & { requestId?: string | null };
  before?: unknown;
  after?: unknown;
  createdAt: string;
}

export function AuditEntries({
  rows,
  isLoading,
  isError,
  onRetry,
  context,
}: {
  rows: AuditRow[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /** Extra text after the resource, e.g. the school on the platform log. */
  context: (row: AuditRow) => string;
}) {
  if (isLoading) {
    return (
      <div
        className="divide-border divide-y"
        aria-busy="true"
        aria-label="Loading"
      >
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 px-5 py-3">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <EmptyState
        title="The audit log could not be loaded."
        description="Check your connection and try again."
        action={
          <Button size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }
  if (!rows || rows.length === 0)
    return <EmptyState title="No matching entries" />;
  return (
    <ul className="divide-border divide-y">
      {rows.map((r) => (
        <AuditEntry key={r._id} row={r} context={context(r)} />
      ))}
    </ul>
  );
}

function AuditEntry({ row, context }: { row: AuditRow; context: string }) {
  const [open, setOpen] = useState(false);
  const changes = auditChanges(row.before, row.after);
  const detailId = `audit-${row._id}`;
  return (
    <li className="px-5 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-xs break-all">{row.action}</p>
        <span className="text-muted-foreground text-xs">
          {new Date(row.createdAt).toLocaleString()}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs break-all">
          resource: {row.resource}
          {context}
          {row.actorRoleAtTime ? ` · by ${row.actorRoleAtTime}` : ""}
        </p>
        {changes.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-xs"
            aria-expanded={open}
            aria-controls={detailId}
            onClick={() => setOpen((v) => !v)}
          >
            {open
              ? "Hide changes"
              : `${changes.length} change${changes.length === 1 ? "" : "s"}`}
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                open && "rotate-180"
              )}
              aria-hidden
            />
          </Button>
        ) : null}
      </div>
      {open ? (
        <div
          id={detailId}
          className="bg-muted/40 mt-2 overflow-x-auto rounded-lg border"
        >
          <table className="w-full text-xs">
            <thead className="text-muted-foreground text-left">
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 font-medium">
                  Field
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Before
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  After
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {changes.map((c) => (
                <tr key={c.field} className="align-top">
                  <th
                    scope="row"
                    className="px-3 py-2 text-left font-mono font-normal"
                  >
                    {c.field}
                  </th>
                  <td className="text-muted-foreground max-w-[16rem] px-3 py-2 font-mono break-all">
                    {formatAuditValue(c.before)}
                  </td>
                  <td className="max-w-[16rem] px-3 py-2 font-mono break-all">
                    {formatAuditValue(c.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </li>
  );
}
