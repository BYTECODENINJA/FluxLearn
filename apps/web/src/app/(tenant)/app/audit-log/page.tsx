"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard } from "@/components/data/data_card";
import { AuditEntries, type AuditRow } from "@/components/data/audit_entries";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export default function AuditLogPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [action, setAction] = useState("");

  const logs = useQuery({
    queryKey: ["audit-logs", { from, to, action }],
    queryFn: () =>
      api.get<AuditRow[]>("/audit-logs", {
        query: {
          from: from || undefined,
          to: to || undefined,
          action: action.trim() || undefined,
          pageSize: 100,
        },
      }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="A record of important changes in your school."
      />

      <DataCard title="Filters">
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <Field label="From" htmlFor="from">
            <Input
              id="from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="To" htmlFor="to">
            <Input
              id="to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
          <Field
            label="Action"
            htmlFor="action"
            hint='Matches the start: "student." or "auth.login"'
          >
            <Input
              id="action"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
          </Field>
        </div>
      </DataCard>

      <DataCard>
        <AuditEntries
          rows={logs.data}
          isLoading={logs.isLoading}
          isError={logs.isError}
          onRetry={() => void logs.refetch()}
          context={() => ""}
        />
      </DataCard>
    </div>
  );
}
