"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreditCard, FileDown } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api_client";
import {
  apiFileUrl,
  type InvoiceItem,
  type StudentFees as Fees,
} from "@/lib/me_data";
import { errorMessage } from "@/lib/form";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { StatTile } from "@/components/records/stat_tile";
import { StatusPill } from "@/components/records/status_pil";

export function StudentFees({
  studentId,
  returnTo,
}: {
  studentId: string;
  /** Where Stripe sends the payer back (validated by the API). */
  returnTo: "my-fees" | "child" | "fees";
}) {
  const q = useQuery({
    queryKey: ["student-record", studentId, "fees"],
    queryFn: () => api.get<Fees>(`/student-records/${studentId}/fees`),
  });
  const [paying, setPaying] = useState<string | null>(null);
  const money = (n: number) =>
    formatCurrency(n, q.data?.locale, q.data?.currency);
  const today = new Date().toISOString().slice(0, 10);

  async function pay(invoice: InvoiceItem) {
    setPaying(invoice._id);
    try {
      const session = await api.post<{ id: string; url: string | null }>(
        `/student-records/${studentId}/invoices/${invoice._id}/checkout`,
        { returnTo }
      );
      if (!session.url)
        throw new Error("Stripe did not return a payment page.");
      window.location.assign(session.url);
    } catch (err) {
      toast.error(
        errorMessage(err, "Online payment is not available right now.")
      );
      setPaying(null);
    }
  }

  const invoiceColumns: Column<InvoiceItem>[] = [
    {
      key: "invoice",
      header: "Invoice",
      render: (r) => (
        <span>
          <span className="font-medium">{r.invoiceNumber}</span>
          <span className="text-muted-foreground block text-xs">
            {r.lines.map((l) => l.name).join(", ") || r.periodKey}
          </span>
        </span>
      ),
    },
    { key: "due", header: "Due", render: (r) => formatDate(r.dueDate) },
    { key: "total", header: "Total", render: (r) => money(r.totalAmount) },
    {
      key: "balance",
      header: "Balance",
      render: (r) => (
        <span className="font-medium tabular-nums">{money(r.remaining)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const open = r.status === "pending" || r.status === "partial";
        return open && r.dueDate.slice(0, 10) < today ? (
          <StatusPill status="overdue" />
        ) : (
          <StatusPill status={r.status} />
        );
      },
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        q.data?.canPay &&
        (r.status === "pending" || r.status === "partial") &&
        r.remaining > 0 ? (
          <Button
            size="sm"
            onClick={() => void pay(r)}
            disabled={paying !== null}
          >
            <CreditCard /> {paying === r._id ? "Opening…" : "Pay online"}
          </Button>
        ) : null,
    },
  ];

  const paymentColumns: Column<Fees["payments"][number]>[] = [
    {
      key: "receipt",
      header: "Receipt",
      render: (r) => <span className="font-medium">{r.receiptNumber}</span>,
    },
    { key: "date", header: "Paid on", render: (r) => formatDate(r.receivedAt) },
    {
      key: "method",
      header: "Method",
      render: (r) => (
        <span className="capitalize">{r.method.replace("_", " ")}</span>
      ),
    },
    { key: "amount", header: "Amount", render: (r) => money(r.amount) },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <Button asChild size="sm" variant="outline">
          <a
            href={apiFileUrl(
              `/student-records/${studentId}/payments/${r._id}/receipt.pdf`
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            <FileDown /> PDF
          </a>
        </Button>
      ),
    },
  ];

  const open = (q.data?.invoices ?? []).filter(
    (i) => i.status === "pending" || i.status === "partial"
  );
  const overdue = open.filter((i) => i.dueDate.slice(0, 10) < today);
  const nextDue = [...open].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate)
  )[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile
          label="Balance due"
          value={q.data ? money(q.data.totals.due) : "—"}
          loading={q.isLoading}
          tone={overdue.length > 0 ? "destructive" : undefined}
          hint={overdue.length > 0 ? `${overdue.length} overdue` : undefined}
        />
        <StatTile
          label="Next due"
          value={nextDue ? formatDate(nextDue.dueDate) : "Nothing due"}
          hint={nextDue ? money(nextDue.remaining) : undefined}
          loading={q.isLoading}
        />
        <StatTile
          label="Paid so far"
          value={
            q.data
              ? money(q.data.payments.reduce((s, p) => s + p.amount, 0))
              : "—"
          }
          loading={q.isLoading}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <DataCard title="Invoices" description="Fees billed to this student.">
        <SimpleTable
          rows={q.data?.invoices}
          columns={invoiceColumns}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          empty={<EmptyState title="No invoices yet" />}
        />
      </DataCard>

      <DataCard
        title="Payments"
        description="Receipts for every payment received."
      >
        <SimpleTable
          rows={q.data?.payments}
          columns={paymentColumns}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          empty={<EmptyState title="No payments yet" />}
        />
      </DataCard>
    </div>
  );
}
