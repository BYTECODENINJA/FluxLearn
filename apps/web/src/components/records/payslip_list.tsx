"use client";

import { FileDown } from "lucide-react";
import type { PayslipItem } from "@/lib/me_data";
import { formatCurrency, formatDate, monthName } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { StatusPill } from "@/components/records/status_pil";

export function PayslipList({
  items,
  isLoading,
  isError,
  onRetry,
  currency,
  locale,
  pdfUrl,
}: {
  items: PayslipItem[] | undefined;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  currency?: string;
  locale?: string;
  /** PDF link for one payslip; omit to hide downloads. */
  pdfUrl?: (p: PayslipItem) => string;
}) {
  const money = (n: number) => formatCurrency(n, locale, currency);
  const columns: Column<PayslipItem>[] = [
    {
      key: "period",
      header: "Month",
      render: (p) => (
        <span>
          <span className="font-medium">
            {monthName(p.month)} {p.year}
          </span>
          <span className="text-muted-foreground block text-xs">
            {p.payslipNumber}
          </span>
        </span>
      ),
    },
    {
      key: "net",
      header: "Net pay",
      render: (p) => (
        <span className="font-medium tabular-nums">{money(p.netAmount)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => <StatusPill status={p.status} />,
    },
    {
      key: "paid",
      header: "Paid on",
      render: (p) => (p.paidAt ? formatDate(p.paidAt) : "—"),
      hideOnMobile: true,
    },
  ];
  if (pdfUrl) {
    columns.push({
      key: "actions",
      header: "",
      render: (p) => (
        <Button asChild size="sm" variant="outline">
          <a href={pdfUrl(p)} target="_blank" rel="noopener noreferrer">
            <FileDown /> PDF
          </a>
        </Button>
      ),
    });
  }
  return (
    <SimpleTable
      rows={items}
      columns={columns}
      isLoading={isLoading}
      isError={isError}
      onRetry={onRetry}
      empty={
        <EmptyState
          title="No payslips yet"
          description="Payslips appear once payroll is run for a month."
        />
      }
    />
  );
}
