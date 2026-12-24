"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import {
  createSalaryStructureSchema,
  updateSalaryStructureSchema,
  type CreateSalaryStructureInput,
  generatePayrollSchema,
  type GeneratePayrollInput,
  paySalarySchema,
} from "@fluxlearn/validation/payroll";
import { api, ApiError } from "@/lib/api_client";
import { blankToUndefined, todayISO } from "@/lib/form";
import { useRecordDrawer } from "@/lib/use_records";
import { useCan } from "@/components/permissions/can";
import { formatCurrency, monthName } from "@/lib/format";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Pager, usePagedList } from "@/components/data/pager";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { env } from "@/lib/env";

type Tab = "structures" | "runs";

interface SalaryStructureRow {
  _id: string;
  name: string;
  baseAmount: number;
  components: { name: string; amount: number; kind: "earning" | "deduction" }[];
  description?: string;
}
interface TeacherRow {
  _id: string;
  firstName: string;
  lastName: string;
  employeeId: string;
}
interface StaffRowApi {
  _id: string;
  firstName: string;
  lastName: string;
  employeeId: string;
}
interface SalaryRecordRow {
  _id: string;
  payslipNumber: string;
  year: number;
  month: number;
  baseAmount: number;
  netAmount: number;
  status: "pending" | "paid" | "cancelled";
  teacherId: string | null;
  staffId: string | null;
  /** Whose payslip it is (name + employee ID); null if the record is gone. */
  employee: { name: string; employeeId: string } | null;
}

const STATUS_COLOR: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  paid: "bg-[var(--success)]/15 text-[var(--success)]",
  cancelled: "bg-muted text-muted-foreground line-through",
};

export default function PayrollPage() {
  const [tab, setTab] = useState<Tab>("structures");
  const qc = useQueryClient();
  const thisYear = new Date().getUTCFullYear();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll"
        description="Salary structures and monthly payroll runs."
      >
        <a
          href={`${env.API_BASE_URL}/reports/payroll/export.csv?year=${thisYear}`}
          target="_blank"
          rel="noopener noreferrer"
          className="border-border hover:bg-muted inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium"
        >
          Export {thisYear} CSV
        </a>
      </PageHeader>
      <div className="border-border flex gap-1 border-b">
        {(["structures", "runs"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize ${
              tab === t
                ? "text-foreground border-primary -mb-px border-b-2"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "runs" ? "Payroll runs" : "Salary structures"}
          </button>
        ))}
      </div>
      {tab === "structures" ? <StructuresTab /> : <RunsTab />}
    </div>
  );
}

const structureCols: Column<SalaryStructureRow>[] = [
  {
    key: "name",
    header: "Name",
    render: (r) => <span className="font-medium">{r.name}</span>,
  },
  {
    key: "base",
    header: "Base",
    render: (r) => (
      <span className="tabular-nums">{formatCurrency(r.baseAmount)}</span>
    ),
  },
  {
    key: "earn",
    header: "Earnings",
    render: (r) => (
      <span className="tabular-nums">
        {formatCurrency(
          r.components
            .filter((c) => c.kind === "earning")
            .reduce((s, c) => s + c.amount, 0)
        )}
      </span>
    ),
  },
  {
    key: "ded",
    header: "Deductions",
    render: (r) => (
      <span className="tabular-nums">
        {formatCurrency(
          r.components
            .filter((c) => c.kind === "deduction")
            .reduce((s, c) => s + c.amount, 0)
        )}
      </span>
    ),
  },
];

function StructuresTab() {
  const qc = useQueryClient();
  const structures = usePagedList<SalaryStructureRow[]>(
    "salary-structures",
    "/salary-structures"
  );
  const can = useCan();
  const drawer = useRecordDrawer<SalaryStructureRow>();
  const editing = drawer.editing;
  const blank: CreateSalaryStructureInput = {
    name: "",
    baseAmount: 0,
    components: [],
    description: "",
  };
  const form = useForm<CreateSalaryStructureInput>({
    resolver: schemaResolver(
      editing ? updateSalaryStructureSchema : createSalaryStructureSchema
    ),
    defaultValues: blank,
    mode: "onTouched",
  });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const formKey = editing ? editing._id : drawer.open ? "new" : null;
  if (formKey !== loadedFor) {
    setLoadedFor(formKey);
    form.reset(
      editing
        ? {
            name: editing.name,
            baseAmount: editing.baseAmount,
            components: editing.components.map((c) => ({ ...c })),
            description: editing.description ?? "",
          }
        : blank
    );
  }

  const mutation = useMutation({
    mutationFn: (v: CreateSalaryStructureInput) =>
      editing
        ? api.patch(`/salary-structures/${editing._id}`, v)
        : api.post("/salary-structures", v),
    onSuccess: () => {
      toast.success(
        editing ? "Salary structure saved." : "Salary structure created."
      );
      void qc.invalidateQueries({ queryKey: ["salary-structures"] });
      drawer.close();
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not save the structure."
      ),
  });

  const columns: Column<SalaryStructureRow>[] = [
    ...structureCols,
    {
      key: "actions",
      header: "",
      render: (r) =>
        can("salary_structure:update") ? (
          <Button size="sm" variant="ghost" onClick={() => drawer.openEdit(r)}>
            Edit
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {can("salary_structure:create") ? (
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add structure
          </Button>
        ) : null}
      </div>

      <FormDrawer
        open={drawer.open}
        title={editing ? "Edit salary structure" : "New salary structure"}
        description={
          editing
            ? "Changes apply to payroll runs from now on; payslips already generated keep their amounts."
            : "Base pay and components for a role."
        }
        onClose={drawer.close}
      >
        <form
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Name"
              htmlFor="name"
              error={form.formState.errors.name?.message}
            >
              <Input
                id="name"
                placeholder="Teacher - Grade 1"
                {...form.register("name")}
              />
            </Field>
            <Field
              label="Base amount"
              htmlFor="baseAmount"
              error={form.formState.errors.baseAmount?.message}
            >
              <Input
                id="baseAmount"
                type="number"
                step="0.01"
                placeholder="45000"
                {...form.register("baseAmount", { valueAsNumber: true })}
              />
            </Field>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Components</p>
            {form.watch("components").map((_, i) => (
              <div
                key={i}
                className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]"
              >
                <Input
                  placeholder="Housing allowance"
                  {...form.register(`components.${i}.name` as const)}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Amount"
                  {...form.register(`components.${i}.amount` as const, {
                    valueAsNumber: true,
                  })}
                />
                <Select {...form.register(`components.${i}.kind` as const)}>
                  <option value="earning">Earning</option>
                  <option value="deduction">Deduction</option>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    form.setValue(
                      "components",
                      form.getValues("components").filter((_, idx) => idx !== i)
                    )
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                form.setValue("components", [
                  ...form.getValues("components"),
                  { name: "", amount: 0, kind: "earning" },
                ])
              }
            >
              Add component
            </Button>
          </div>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save"}
          </Button>
        </form>
      </FormDrawer>

      <DataCard>
        <SimpleTable
          rows={structures.rows}
          columns={columns}
          isLoading={structures.isLoading}
          empty={<EmptyState title="No salary structures yet" />}
        />
        <Pager
          page={structures.page}
          totalPages={structures.totalPages}
          total={structures.total}
          onPage={structures.setPage}
        />
      </DataCard>
    </div>
  );
}

function RunsTab() {
  const qc = useQueryClient();
  const can = useCan();
  const canPay = can("salary:pay");
  const [markingPaid, setMarkingPaid] = useState<SalaryRecordRow | null>(null);
  const runs = usePagedList<SalaryRecordRow[]>(
    "salary-records",
    "/salary-records"
  );
  const structures = useQuery({
    queryKey: ["salary-structures", "options"],
    queryFn: () =>
      api.get<SalaryStructureRow[]>("/salary-structures", {
        query: { pageSize: 100 },
      }),
  });
  const teachers = useQuery({
    queryKey: ["teachers", "options"],
    queryFn: () =>
      api.get<TeacherRow[]>("/teachers", { query: { pageSize: 100 } }),
  });
  const staff = useQuery({
    queryKey: ["staff", "options"],
    queryFn: () =>
      api.get<StaffRowApi[]>("/staff", { query: { pageSize: 100 } }),
  });

  const [generating, setGenerating] = useState(false);
  const form = useForm<GeneratePayrollInput>({
    resolver: schemaResolver(generatePayrollSchema),
    defaultValues: {
      year: new Date().getUTCFullYear(),
      month: new Date().getUTCMonth() + 1,
      structureId: "",
      teacherIds: [],
      staffIds: [],
    },
    mode: "onTouched",
  });

  const generate = useMutation({
    mutationFn: (v: GeneratePayrollInput) =>
      api.post<{ created: number; skipped: number }>(
        "/salary-records/generate",
        v
      ),
    onSuccess: (res) => {
      toast.success(
        `Generated ${res.created} payslip(s) (${res.skipped} already existed).`
      );
      void qc.invalidateQueries({ queryKey: ["salary-records"] });
      form.reset();
      setGenerating(false);
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not generate."
      ),
  });

  const cols: Column<SalaryRecordRow>[] = [
    {
      key: "no",
      header: "Payslip",
      render: (r) => (
        <span className="font-mono text-xs">{r.payslipNumber}</span>
      ),
    },
    {
      key: "employee",
      header: "Employee",
      render: (r) =>
        r.employee ? (
          <div className="min-w-0">
            <p className="truncate font-medium">{r.employee.name}</p>
            <p className="text-muted-foreground text-xs">
              {r.employee.employeeId} · {r.teacherId ? "Teacher" : "Staff"}
            </p>
          </div>
        ) : (
          <span className="text-muted-foreground">Unknown employee</span>
        ),
    },
    {
      key: "period",
      header: "Period",
      render: (r) => `${monthName(r.month)} ${r.year}`,
    },
    {
      key: "net",
      header: "Net",
      render: (r) => (
        <span className="tabular-nums">{formatCurrency(r.netAmount)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span
          className={`rounded px-2 py-0.5 text-xs capitalize ${STATUS_COLOR[r.status]}`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RecordActions
          record={r}
          canPay={canPay}
          onMarkPaid={() => setMarkingPaid(r)}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setGenerating((v) => !v)}>
          {generating ? "Cancel" : "Generate payroll"}
        </Button>
      </div>

      {generating ? (
        <DataCard title="Generate payroll">
          <form
            onSubmit={form.handleSubmit((v) => generate.mutate(v))}
            className="space-y-4 p-5"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label="Year"
                htmlFor="year"
                error={form.formState.errors.year?.message}
              >
                <Input
                  id="year"
                  type="number"
                  {...form.register("year", { valueAsNumber: true })}
                />
              </Field>
              <Field
                label="Month"
                htmlFor="month"
                error={form.formState.errors.month?.message}
              >
                <Select
                  id="month"
                  {...form.register("month", { valueAsNumber: true })}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {monthName(m)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Salary structure"
                htmlFor="structureId"
                error={form.formState.errors.structureId?.message}
              >
                <Select id="structureId" {...form.register("structureId")}>
                  <option value="">- pick one -</option>
                  {(structures.data ?? []).map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({formatCurrency(s.baseAmount)})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field
              label="Teachers"
              htmlFor="teacherIds"
              hint="Hold Ctrl/Cmd to multi-select."
              error={
                form.formState.errors.teacherIds?.message as string | undefined
              }
            >
              <Select
                id="teacherIds"
                multiple
                size={5}
                onChange={(e) => {
                  const ids = Array.from(e.target.selectedOptions).map(
                    (o) => o.value
                  );
                  form.setValue("teacherIds", ids);
                }}
              >
                {(teachers.data ?? []).map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.firstName} {t.lastName} ({t.employeeId})
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Non-teaching staff"
              htmlFor="staffIds"
              hint="Hold Ctrl/Cmd to multi-select."
              error={
                form.formState.errors.staffIds?.message as string | undefined
              }
            >
              <Select
                id="staffIds"
                multiple
                size={5}
                onChange={(e) => {
                  const ids = Array.from(e.target.selectedOptions).map(
                    (o) => o.value
                  );
                  form.setValue("staffIds", ids);
                }}
              >
                {(staff.data ?? []).map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.firstName} {s.lastName} ({s.employeeId})
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" disabled={generate.isPending}>
              {generate.isPending ? "Generating…" : "Generate"}
            </Button>
          </form>
        </DataCard>
      ) : null}

      <DataCard>
        <SimpleTable
          rows={runs.rows}
          columns={cols}
          isLoading={runs.isLoading}
          empty={<EmptyState title="No payroll runs yet" />}
        />
        <Pager
          page={runs.page}
          totalPages={runs.totalPages}
          total={runs.total}
          onPage={runs.setPage}
        />
      </DataCard>
      {markingPaid ? (
        <MarkPaidDrawer
          record={markingPaid}
          onClose={() => setMarkingPaid(null)}
        />
      ) : null}
    </div>
  );
}

interface MarkPaidValues {
  paidAt: string | undefined;
  method: "cash" | "bank_transfer" | "online" | "cheque" | "other";
  reference: string;
  notes: string;
}

// Record a salary paid outside fluxlearn (bank transfer, cash, cheque). Uses
// POST /salary-records/:id/pay (salary:pay); no money moves through Stripe.
function MarkPaidDrawer({
  record,
  onClose,
}: {
  record: SalaryRecordRow;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<MarkPaidValues>({
    resolver: schemaResolver(paySalarySchema),
    defaultValues: {
      paidAt: todayISO(),
      method: "bank_transfer",
      reference: "",
      notes: "",
    },
    mode: "onTouched",
  });
  const pay = useMutation({
    mutationFn: (v: MarkPaidValues) =>
      api.post(`/salary-records/${record._id}/pay`, {
        ...v,
        paidAt: v.paidAt ? new Date(v.paidAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      toast.success(`Payslip ${record.payslipNumber} marked as paid.`);
      void qc.invalidateQueries({ queryKey: ["salary-records"] });
      onClose();
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not mark the payslip as paid."
      ),
  });
  const { errors } = form.formState;
  return (
    <FormDrawer
      open
      title="Mark as paid"
      description={`${record.employee ? `${record.employee.name} · ` : ""}${record.payslipNumber} · ${monthName(record.month)} ${record.year} · ${formatCurrency(record.netAmount)}. For salary paid outside fluxlearn - no card is charged.`}
      onClose={onClose}
    >
      <form
        onSubmit={form.handleSubmit((v) => pay.mutate(v))}
        className="space-y-4"
        noValidate
        aria-busy={pay.isPending}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Paid on"
            htmlFor="mp-date"
            error={errors.paidAt?.message}
          >
            <Input
              id="mp-date"
              type="date"
              {...form.register("paidAt", { setValueAs: blankToUndefined })}
            />
          </Field>
          <Field
            label="Method"
            htmlFor="mp-method"
            error={errors.method?.message}
          >
            <Select id="mp-method" {...form.register("method")}>
              <option value="bank_transfer">Bank transfer</option>
              <option value="cash">Cash</option>
              <option value="cheque">Cheque</option>
              <option value="online">Online</option>
              <option value="other">Other</option>
            </Select>
          </Field>
        </div>
        <Field
          label="Reference (optional)"
          htmlFor="mp-ref"
          hint="Bank transaction or cheque number."
          error={errors.reference?.message}
        >
          <Input id="mp-ref" {...form.register("reference")} />
        </Field>
        <Field
          label="Notes (optional)"
          htmlFor="mp-notes"
          error={errors.notes?.message}
        >
          <Input id="mp-notes" {...form.register("notes")} />
        </Field>
        <Button type="submit" disabled={pay.isPending}>
          {pay.isPending ? "Saving…" : "Mark as paid"}
        </Button>
      </form>
    </FormDrawer>
  );
}

function RecordActions({
  record,
  canPay,
  onMarkPaid,
}: {
  record: SalaryRecordRow;
  canPay: boolean;
  onMarkPaid: () => void;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <a
        href={`${env.API_BASE_URL}/salary-records/${record._id}/payslip.pdf`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline-offset-4 hover:underline"
      >
        Payslip
      </a>
      {canPay && record.status === "pending" ? (
        <Button type="button" size="sm" variant="outline" onClick={onMarkPaid}>
          Mark paid
        </Button>
      ) : null}
    </div>
  );
}
