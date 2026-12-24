"use client";

import { useEffect, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { toast } from "sonner";
import { type z } from "zod";
import {
  createFeeStructureSchema,
  updateFeeStructureSchema,
  generateInvoicesSchema,
  createPaymentSchema,
  type CreateFeeStructureInput,
  type CreatePaymentInput,
} from "@fluxlearn/validation/finance";
import { api, ApiError } from "@/lib/api_client";
import { schemaResolver, errorMessage } from "@/lib/form";
import { formatCurrency, formatDate } from "@/lib/format";
import { redirectToInvoiceCheckout } from "@/lib/fee_checkout";
import { apiFileUrl } from "@/lib/me_data";
import { useCan } from "@/components/permissions/can";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Pager } from "@/components/data/pager";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/records/status_pil";
import {
  PersonSearch,
  type PickedPerson,
} from "@/components/operations/person_search";
import { FileDown, Plus, CreditCard, Pencil } from "lucide-react";

type Tab = "structures" | "invoices" | "payments";
interface YearRow {
  _id: string;
  name: string;
  isCurrent: boolean;
}
interface StructureRow {
  _id: string;
  academicYearId: string;
  name: string;
  frequency: "one_time" | "monthly" | "quarterly" | "yearly";
  dueDayOfPeriod: number;
  items: { name: string; amount: number; description?: string }[];
  totalAmount: number;
  description?: string;
}
interface StudentBrief {
  name: string;
  admissionNumber: string;
}
interface InvoiceRow {
  _id: string;
  studentId: string;
  student: StudentBrief | null;
  invoiceNumber: string;
  periodKey: string;
  totalAmount: number;
  amountPaid: number;
  amountWaived: number;
  dueDate: string;
  status: "pending" | "partial" | "paid" | "waived" | "cancelled";
}
interface PaymentRow {
  _id: string;
  invoiceId: string;
  studentId: string;
  receiptNumber: string;
  amount: number;
  method: string;
  receivedAt: string;
  reference?: string;
}
interface StudentRow {
  _id: string;
  firstName: string;
  lastName: string;
  admissionNumber: string;
}
interface ClassRow {
  _id: string;
  name: string;
}
interface SectionRow {
  _id: string;
  name: string;
}
const emptyStructure: CreateFeeStructureInput = {
  academicYearId: "",
  name: "",
  frequency: "one_time",
  dueDayOfPeriod: 5,
  items: [{ name: "", amount: 0, description: "" }],
  description: "",
};
const openInvoice = (r: InvoiceRow) =>
  r.status === "pending" || r.status === "partial";
const remaining = (r: InvoiceRow) =>
  Math.max(0, r.totalAmount - r.amountPaid - r.amountWaived);

function useRows<T>(
  key: string,
  path: string,
  query: Record<string, string | number | undefined> = {}
) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: [key, page, query],
    queryFn: () => api.getPage<T[]>(path, { page, pageSize: 20, ...query }),
  });
  return {
    ...q,
    rows: q.data?.items ?? [],
    page,
    setPage,
    totalPages: q.data?.totalPages ?? 1,
  };
}

export default function FeesPage() {
  const qc = useQueryClient();
  const can = useCan();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<Tab>(() =>
    params.get("checkout") === "success" ? "payments" : "invoices"
  );
  const [editing, setEditing] = useState<StructureRow | null>(null);
  const [structureOpen, setStructureOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [pickedStudent, setPickedStudent] = useState<PickedPerson | null>(null);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [classId, setClassId] = useState("");

  useEffect(() => {
    const result = params.get("checkout");
    if (!result) return;
    setTab(result === "success" ? "payments" : "invoices");
    if (result === "success") {
      toast.success(
        "Payment received. The receipt will appear after confirmation."
      );
      void qc.invalidateQueries({ queryKey: ["fee-invoices"] });
      void qc.invalidateQueries({ queryKey: ["fee-payments"] });
    } else if (result === "cancel")
      toast("Payment cancelled. Nothing was charged.");
    const next = new URLSearchParams(params.toString());
    next.delete("checkout");
    router.replace((next.size ? `${pathname}?${next}` : pathname) as Route, {
      scroll: false,
    });
  }, [params, pathname, router, qc]);

  const yearsQ = useQuery({
    queryKey: ["academic-years"],
    queryFn: () =>
      api.get<YearRow[]>("/academic-years", { query: { pageSize: 100 } }),
  });
  const years = yearsQ.data ?? [];
  const [yearId, setYearId] = useState("");
  const structures = useRows<StructureRow>(
    "fee-structures",
    "/finance/fee-structures",
    yearId ? { academicYearId: yearId } : {}
  );
  const invoices = useRows<InvoiceRow>("fee-invoices", "/fee-invoices");
  const payments = useRows<PaymentRow>("fee-payments", "/fee-payments");
  const classesQ = useQuery({
    queryKey: ["classes", "fee-generate", yearId],
    queryFn: () =>
      api.get<ClassRow[]>("/classes", {
        query: { academicYearId: yearId, pageSize: 100 },
      }),
    enabled: Boolean(yearId && generateOpen),
  });
  const sectionsQ = useQuery({
    queryKey: ["sections", "fee-generate", classId],
    queryFn: () =>
      api.get<SectionRow[]>("/sections", { query: { classId, pageSize: 100 } }),
    enabled: Boolean(classId && generateOpen),
  });
  const selectedStudent = pickedStudent?._id ?? "";
  const studentInvoices = useQuery({
    queryKey: ["fee-invoices", "student", selectedStudent],
    queryFn: () =>
      api.get<InvoiceRow[]>("/fee-invoices", {
        query: { studentId: selectedStudent, pageSize: 100 },
      }),
    enabled: Boolean(selectedStudent && paymentOpen),
  });

  const structureForm = useForm<CreateFeeStructureInput>({
    resolver: schemaResolver(createFeeStructureSchema),
    defaultValues: emptyStructure,
  });
  const items = useFieldArray({
    control: structureForm.control,
    name: "items",
  });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const structureKey = structureOpen ? (editing?._id ?? "new") : null;
  if (structureKey !== loadedFor) {
    setLoadedFor(structureKey);
    structureForm.reset(
      editing
        ? {
            academicYearId: editing.academicYearId,
            name: editing.name,
            frequency: editing.frequency,
            dueDayOfPeriod: editing.dueDayOfPeriod,
            items: editing.items,
            description: editing.description ?? "",
          }
        : emptyStructure
    );
  }
  const structureMutation = useMutation({
    mutationFn: (v: CreateFeeStructureInput) =>
      editing
        ? api.patch(`/finance/fee-structures/${editing._id}`, {
            name: v.name,
            frequency: v.frequency,
            dueDayOfPeriod: v.dueDayOfPeriod,
            items: v.items,
          })
        : api.post("/finance/fee-structures", v),
    onSuccess: () => {
      toast.success(
        editing ? "Fee structure saved." : "Fee structure created."
      );
      void qc.invalidateQueries({ queryKey: ["fee-structures"] });
      setStructureOpen(false);
    },
    onError: (e: unknown) =>
      toast.error(errorMessage(e, "Could not save the fee structure.")),
  });
  const generateForm = useForm<z.input<typeof generateInvoicesSchema>>({
    resolver: schemaResolver(generateInvoicesSchema),
    defaultValues: {
      feeStructureId: "",
      periodKey: "",
      sectionId: "",
      dueDate: new Date(),
    },
  });
  const generateMutation = useMutation({
    mutationFn: (v: z.input<typeof generateInvoicesSchema>) =>
      api.post<{ created: number; skipped: number }>(
        "/fee-invoices/generate",
        v
      ),
    onSuccess: (r) => {
      toast.success(
        `${r.created} invoice${r.created === 1 ? "" : "s"} created; ${r.skipped} already existed.`
      );
      void qc.invalidateQueries({ queryKey: ["fee-invoices"] });
      setGenerateOpen(false);
      generateForm.reset();
    },
    onError: (e: unknown) =>
      toast.error(errorMessage(e, "Could not generate invoices.")),
  });
  const paymentForm = useForm<CreatePaymentInput>({
    resolver: schemaResolver(createPaymentSchema),
    defaultValues: {
      invoiceId: "",
      amount: 0,
      method: "cash",
      reference: "",
      notes: "",
    },
    mode: "onTouched",
  });
  const payMutation = useMutation({
    mutationFn: (v: CreatePaymentInput) => api.post("/fee-payments", v),
    onSuccess: () => {
      toast.success("Payment recorded.");
      void qc.invalidateQueries({ queryKey: ["fee-invoices"] });
      void qc.invalidateQueries({ queryKey: ["fee-payments"] });
      setPaymentOpen(false);
    },
    onError: (e: unknown) =>
      toast.error(errorMessage(e, "Could not record the payment.")),
  });
  const beginPayment = (invoice?: InvoiceRow) => {
    setPickedStudent(
      invoice
        ? {
            _id: invoice.studentId,
            name: invoice.student?.name ?? "Student",
            detail: invoice.student?.admissionNumber ?? "",
          }
        : null
    );
    setPaymentOpen(true);
    paymentForm.reset({
      invoiceId: invoice?._id ?? "",
      amount: invoice ? remaining(invoice) : 0,
      method: "cash",
      reference: "",
      notes: "",
    });
  };
  const openForStudent = (person: PickedPerson | null) => {
    setPickedStudent(person);
    paymentForm.reset({
      invoiceId: "",
      amount: 0,
      method: "cash",
      reference: "",
      notes: "",
    });
  };
  const chooseInvoice = (id: string) => {
    const invoice = (studentInvoices.data ?? []).find((r) => r._id === id);
    paymentForm.setValue("invoiceId", id);
    paymentForm.setValue("amount", invoice ? remaining(invoice) : 0, {
      shouldValidate: true,
    });
  };
  const startCheckout = async (id: string) => {
    setCheckoutId(id);
    try {
      await redirectToInvoiceCheckout(id);
    } catch (e) {
      toast.error(
        errorMessage(e, "Online checkout is not available right now.")
      );
      setCheckoutId(null);
    }
  };

  const structureCols: Column<StructureRow>[] = [
    {
      key: "name",
      header: "Name",
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: "frequency",
      header: "Frequency",
      render: (r) => r.frequency.replaceAll("_", " "),
    },
    {
      key: "total",
      header: "Total",
      render: (r) =>
        formatCurrency(
          r.totalAmount ?? r.items.reduce((s, i) => s + i.amount, 0)
        ),
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        can("fee_structure:update") ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(r);
              setStructureOpen(true);
            }}
          >
            <Pencil /> Edit
          </Button>
        ) : null,
    },
  ];
  const invoiceCols: Column<InvoiceRow>[] = [
    {
      key: "student",
      header: "Student",
      render: (r) => (
        <span className="font-medium">
          {r.student?.name ?? "Student"}
          <span className="text-muted-foreground block text-xs">
            {r.student?.admissionNumber ?? ""}
          </span>
        </span>
      ),
    },
    {
      key: "invoice",
      header: "Invoice",
      render: (r) => (
        <span className="font-medium">
          {r.invoiceNumber}
          <span className="text-muted-foreground block text-xs">
            {r.periodKey}
          </span>
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      render: (r) => formatCurrency(r.totalAmount),
    },
    {
      key: "paid",
      header: "Paid",
      render: (r) => formatCurrency(r.amountPaid),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusPill status={r.status} />,
    },
    { key: "due", header: "Due", render: (r) => formatDate(r.dueDate) },
    {
      key: "actions",
      header: "",
      render: (r) =>
        openInvoice(r) ? (
          <div className="flex gap-2">
            {can("fee:collect") ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => beginPayment(r)}
                >
                  Record
                </Button>
                <Button
                  size="sm"
                  onClick={() => void startCheckout(r._id)}
                  disabled={checkoutId !== null}
                >
                  <CreditCard />
                  {checkoutId === r._id ? "Opening…" : "Pay"}
                </Button>
              </>
            ) : null}
          </div>
        ) : null,
    },
  ];
  const paymentCols: Column<PaymentRow>[] = [
    {
      key: "receipt",
      header: "Receipt",
      render: (r) => <span className="font-medium">{r.receiptNumber}</span>,
    },
    { key: "date", header: "Date", render: (r) => formatDate(r.receivedAt) },
    {
      key: "amount",
      header: "Amount",
      render: (r) => formatCurrency(r.amount),
    },
    {
      key: "method",
      header: "Method",
      render: (r) => r.method.replaceAll("_", " "),
    },
    {
      key: "pdf",
      header: "",
      render: (r) => (
        <Button asChild size="sm" variant="outline">
          <a href={apiFileUrl(`/fee-payments/${r._id}/receipt.pdf`)}>
            <FileDown /> PDF
          </a>
        </Button>
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto">
      <PageHeader
        title="Fees"
        description="Fee structures, invoices and payment receipts."
      >
        <Button
          size="sm"
          variant="outline"
          disabled
          aria-label="Export finance report"
        >
          Export
        </Button>
        {tab === "structures" && can("fee_structure:create") ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setStructureOpen(true);
            }}
            disabled={!yearId}
          >
            <Plus /> Add structure
          </Button>
        ) : null}
        {tab === "invoices" && can("fee_structure:create") ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setGenerateOpen(true)}
            disabled={!structures.rows.length}
          >
            <Plus /> Generate
          </Button>
        ) : null}
        {tab === "payments" && can("fee:collect") ? (
          <Button size="sm" onClick={() => beginPayment()}>
            <Plus /> Record payment
          </Button>
        ) : null}
      </PageHeader>
      <nav className="flex gap-6 border-b" aria-label="Fee sections">
        {(["structures", "invoices", "payments"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`-mb-px border-b-2 px-1 pb-3 text-sm capitalize ${tab === value ? "border-primary text-foreground font-medium" : "text-muted-foreground border-transparent"}`}
          >
            {value}
          </button>
        ))}
      </nav>
      {tab === "structures" ? (
        <>
          <div className="max-w-xs">
            <Field label="Academic year" htmlFor="fee-year">
              <Select
                id="fee-year"
                value={yearId}
                onChange={(e) => {
                  setYearId(e.target.value);
                  structures.setPage(1);
                }}
              >
                <option value="">Select academic year</option>
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                    {y.isCurrent ? " (current)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <DataCard title="Fee structures">
            <SimpleTable
              rows={structures.rows}
              columns={structureCols}
              isLoading={structures.isLoading}
              isError={structures.isError}
              onRetry={() => void structures.refetch()}
              empty={
                <EmptyState
                  title={
                    yearId
                      ? "No structures for this year"
                      : "Choose an academic year"
                  }
                />
              }
            />
            {yearId ? (
              <Pager
                page={structures.page}
                totalPages={structures.totalPages}
                total={structures.data?.total ?? 0}
                onPage={structures.setPage}
              />
            ) : null}
          </DataCard>
        </>
      ) : null}
      {tab === "invoices" ? (
        <DataCard title="Invoices">
          <SimpleTable
            rows={invoices.rows}
            columns={invoiceCols}
            isLoading={invoices.isLoading}
            isError={invoices.isError}
            onRetry={() => void invoices.refetch()}
            empty={<EmptyState title="No invoices yet" />}
          />
          <Pager
            page={invoices.page}
            totalPages={invoices.totalPages}
            total={invoices.data?.total ?? 0}
            onPage={invoices.setPage}
          />
        </DataCard>
      ) : null}
      {tab === "payments" ? (
        <DataCard title="Payments">
          <SimpleTable
            rows={payments.rows}
            columns={paymentCols}
            isLoading={payments.isLoading}
            isError={payments.isError}
            onRetry={() => void payments.refetch()}
            empty={<EmptyState title="No payments recorded" />}
          />
          <Pager
            page={payments.page}
            totalPages={payments.totalPages}
            total={payments.data?.total ?? 0}
            onPage={payments.setPage}
          />
        </DataCard>
      ) : null}

      <FormDrawer
        open={structureOpen}
        title={editing ? "Edit fee structure" : "New fee structure"}
        description={
          editing
            ? "The academic year is locked. Existing invoices keep their original amounts."
            : "Define a fee amount and when it is due."
        }
        onClose={() => setStructureOpen(false)}
      >
        <form
          className="space-y-4"
          noValidate
          onSubmit={structureForm.handleSubmit((v) =>
            structureMutation.mutate(v)
          )}
        >
          <Field label="Academic year">
            <Select
              disabled={Boolean(editing)}
              {...structureForm.register("academicYearId")}
            >
              <option value="">Choose a year</option>
              {years.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Name">
            <Input {...structureForm.register("name")} placeholder="Tuition" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Frequency">
              <Select {...structureForm.register("frequency")}>
                <option value="one_time">One time</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </Field>
            <Field label="Due day">
              <Input
                type="number"
                min="1"
                max="31"
                {...structureForm.register("dueDayOfPeriod")}
              />
            </Field>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Items</h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  items.append({ name: "", amount: 0, description: "" })
                }
              >
                <Plus /> Add item
              </Button>
            </div>
            {items.fields.map((field, i) => (
              <div
                key={field.id}
                className="grid grid-cols-[1fr_110px_auto] items-end gap-2"
              >
                <Field label={i === 0 ? "Item name" : `Item ${i + 1}`}>
                  <Input {...structureForm.register(`items.${i}.name`)} />
                </Field>
                <Field label={i === 0 ? "Amount" : "Amount"}>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    {...structureForm.register(`items.${i}.amount`)}
                  />
                </Field>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={items.fields.length === 1}
                  aria-label="Remove item"
                  onClick={() => items.remove(i)}
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStructureOpen(false)}
            >
              Cancel
            </Button>
            <Button disabled={structureMutation.isPending}>
              {structureMutation.isPending ? "Saving…" : "Save structure"}
            </Button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer
        open={generateOpen}
        title="Generate invoices"
        description="Create invoices for students enrolled in a class section."
        onClose={() => setGenerateOpen(false)}
      >
        <form
          className="space-y-4"
          noValidate
          onSubmit={generateForm.handleSubmit((v) =>
            generateMutation.mutate(v)
          )}
        >
          <Field label="Fee structure">
            <Select {...generateForm.register("feeStructureId")}>
              <option value="">Choose structure</option>
              {structures.rows.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Period key">
            <Input
              placeholder="2026-06 or annual"
              {...generateForm.register("periodKey")}
            />
          </Field>
          <Field label="Class">
            <Select
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                generateForm.setValue("sectionId", "");
              }}
            >
              <option value="">Choose class</option>
              {(classesQ.data ?? []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Section">
            <Select disabled={!classId} {...generateForm.register("sectionId")}>
              <option value="">Choose section</option>
              {(sectionsQ.data ?? []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date">
            <Input
              type="date"
              {...generateForm.register("dueDate", {
                setValueAs: (v) => (v ? new Date(`${v}T00:00:00`) : undefined),
              })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setGenerateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                generateMutation.isPending ||
                !classId ||
                !generateForm.watch("sectionId") ||
                !generateForm.watch("feeStructureId") ||
                !generateForm.watch("periodKey") ||
                !generateForm.watch("dueDate")
              }
            >
              {generateMutation.isPending ? "Generating…" : "Generate invoices"}
            </Button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer
        open={paymentOpen}
        title="Record payment"
        description="Search for a student to choose any open invoice."
        onClose={() => setPaymentOpen(false)}
      >
        <form
          className="space-y-4"
          noValidate
          onSubmit={paymentForm.handleSubmit((v) => payMutation.mutate(v))}
        >
          <Field label="Find student" htmlFor="payment-student">
            <PersonSearch
              id="payment-student"
              kind="student"
              value={pickedStudent}
              onChange={openForStudent}
            />
          </Field>
          {selectedStudent ? (
            <Field label="Open invoice">
              <Select
                value={paymentForm.watch("invoiceId")}
                onChange={(e) => chooseInvoice(e.target.value)}
              >
                <option value="">Choose invoice</option>
                {(studentInvoices.data ?? []).filter(openInvoice).map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.invoiceNumber} · {r.periodKey} · balance{" "}
                    {formatCurrency(remaining(r))}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Amount">
            <Input
              type="number"
              min="0.01"
              step="0.01"
              {...paymentForm.register("amount")}
            />
          </Field>
          <Field label="Payment method">
            <Select {...paymentForm.register("method")}>
              <option value="cash">Cash</option>
              <option value="mpesa_paybill">M-Pesa PayBill</option>
              <option value="mpesa_stk">M-Pesa STK</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="cheque">Cheque</option>
              <option value="online">Online</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Reference">
            <Input {...paymentForm.register("reference")} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPaymentOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                payMutation.isPending ||
                !paymentForm.watch("invoiceId") ||
                !(studentInvoices.data ?? []).filter(openInvoice).length
              }
            >
              {payMutation.isPending ? "Saving…" : "Record payment"}
            </Button>
          </div>
        </form>
      </FormDrawer>
    </div>
  );
}
