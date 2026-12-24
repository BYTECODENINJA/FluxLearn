"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api_client";
import { apiFileUrl, type MyPayslips } from "@/lib/me_data";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { PayslipList } from "@/components/records/payslip_list";

export default function MyPayslipsPage() {
  const q = useQuery({
    queryKey: ["me", "payslips"],
    queryFn: () => api.get<MyPayslips>("/me/payslips"),
  });
  return (
    <div className="space-y-6">
      <PageHeader
        title="My payslips"
        description="Monthly pay with a PDF for each month."
      />
      <DataCard>
        {q.data && !q.data.linked ? (
          <EmptyState
            title="No staff record is linked to your account"
            description="Ask the school office to link your sign-in to your teacher or staff record."
          />
        ) : (
          <PayslipList
            items={q.data?.items}
            isLoading={q.isLoading}
            isError={q.isError}
            onRetry={() => void q.refetch()}
            currency={q.data?.currency}
            locale={q.data?.locale}
            pdfUrl={(p) => apiFileUrl(`/me/payslips/${p._id}/payslip.pdf`)}
          />
        )}
      </DataCard>
    </div>
  );
}
