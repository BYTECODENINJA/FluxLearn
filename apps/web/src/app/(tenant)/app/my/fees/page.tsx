"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page_header";
import { CheckoutNotice } from "@/components/records/checkout_notice";
import { SelfStudent } from "@/components/records/self_student";
import { StudentFees } from "@/components/records/students_fees";

export default function MyFeesPage() {
  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <CheckoutNotice />
      </Suspense>
      <PageHeader
        title="My fees"
        description="Invoices, payments and receipts."
      />
      <SelfStudent>{(id) => <StudentFees studentId={id} />}</SelfStudent>
    </div>
  );
}
