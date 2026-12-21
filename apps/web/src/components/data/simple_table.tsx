"use client";

import { useMemo } from "react";
import {
  flexRender,
  tableFeatures,
  useTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
  /** Leave this column out of the stacked mobile card. */
  hideOnMobile?: boolean;
}

// Core features only: rows arrive one page at a time from the server, so the
// table does no client-side sorting, filtering, or paging.
const FEATURES = tableFeatures({});

// Server-paginated table on TanStack Table (rows arrive one page at a time).
// Under `sm` each row becomes a card: the first column is its title, an
// `actions` column sits top-right, and the rest are label/value pairs.
export function SimpleTable<T extends { _id: string }>({
  rows,
  columns,
  isLoading,
  isError,
  onRetry,
  empty,
}: {
  rows: T[] | undefined;
  columns: Column<T>[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  empty?: React.ReactNode;
}) {
  const defs = useMemo<ColumnDef<typeof FEATURES, T>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        header: c.header,
        cell: ({ row }) => c.render(row.original),
        meta: c,
      })),
    [columns]
  );
  const data = useMemo(() => rows ?? [], [rows]);
  const table = useTable<typeof FEATURES, T>({
    features: FEATURES,
    data,
    columns: defs,
    getRowId: (row) => row._id,
  });

  if (isLoading) {
    return (
      <div
        className="divide-border divide-y"
        aria-busy="true"
        aria-label="Loading"
      >
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex h-14 items-center gap-4 px-5">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-1/4" />
            <Skeleton className="hidden h-3 w-1/6 sm:block" />
          </div>
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div
        role="alert"
        className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center"
      >
        <p className="text-sm font-medium">This list could not be loaded.</p>
        <p className="text-muted-foreground max-w-sm text-sm">
          Check your connection and try again.
        </p>
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }
  if (data.length === 0) {
    return <div className="flex flex-1 flex-col">{empty}</div>;
  }

  const [titleCol, ...restCols] = columns;
  const actionCol = restCols.find((c) => c.key === "actions");
  const detailCols = restCols.filter(
    (c) => c.key !== "actions" && !c.hideOnMobile
  );

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      {/* >= sm: table with a sticky header. */}
      <table className="hidden w-full text-sm sm:table">
        <thead className="bg-muted/80 text-muted-foreground sticky top-0 z-10 text-xs tracking-wider uppercase backdrop-blur">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const col = header.column.columnDef.meta as Column<T>;
                return (
                  <th
                    key={header.id}
                    scope="col"
                    className={cn(
                      "px-5 py-3 text-left font-medium whitespace-nowrap",
                      col.className
                    )}
                  >
                    {col.key === "actions" ? (
                      <span className="sr-only">Actions</span>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody className="divide-border divide-y">
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="hover:bg-muted/30">
              {row.getAllCells().map((cell) => {
                const col = cell.column.columnDef.meta as Column<T>;
                return (
                  <td
                    key={cell.id}
                    className={cn(
                      "px-5 py-3 align-middle",
                      col.key === "actions" && "w-12 py-1 text-right",
                      col.className
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* < sm: stacked cards. */}
      <ul className="divide-border divide-y sm:hidden">
        {data.map((row) => (
          <li key={row._id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 text-sm">
                {titleCol?.render(row)}
              </div>
              {actionCol ? (
                <div className="-mt-1 -mr-2 shrink-0">
                  {actionCol.render(row)}
                </div>
              ) : null}
            </div>
            {detailCols.length > 0 ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {detailCols.map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-muted-foreground text-xs leading-5">
                      {c.header}
                    </dt>
                    <dd className="min-w-0 break-words">{c.render(row)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Toolbar above a list: search on the left, filters after it.
export function ListToolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-border flex flex-col gap-2 border-b p-3 sm:flex-row sm:flex-wrap sm:items-center">
      {children}
    </div>
  );
}
