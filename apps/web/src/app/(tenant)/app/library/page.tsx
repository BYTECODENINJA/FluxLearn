"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookPlus, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import {
  createBookSchema,
  updateBookSchema,
} from "@fluxlearn/validation/operations";
import { api } from "@/lib/api_client";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useListParams } from "@/lib/use_list_params";
import { useCan } from "@/components/permissions/can";
import { PageHeader } from "@/components/layout/page_header";
import { FormDrawer } from "@/components/layout/form_drawer";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Pager } from "@/components/data/pager";
import { SearchInput } from "@/components/data/search_input";
import { RowActions } from "@/components/data/row_actions";
import { StatusPill } from "@/components/records/status_pil";
import {
  PersonSearch,
  type PersonKind,
  type PickedPerson,
} from "@/components/operations/person_search";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface Book {
  _id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  shelf: string;
  copies: number;
  onLoan: number;
  available: number;
}
interface Loan {
  _id: string;
  bookId: string;
  title: string;
  author: string;
  borrowerType: string;
  borrower: string;
  issuedAt: string;
  dueAt: string;
  returnedAt: string | null;
  overdue: boolean;
}

export default function LibraryPage() {
  const can = useCan();
  const manage = can("library:manage");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Library"
        description={
          manage
            ? "Catalogue, loans and returns."
            : "Browse the catalogue and see what you have out."
        }
      />
      <Tabs defaultValue="catalogue" className="space-y-4">
        <TabsList>
          <TabsTrigger value="catalogue">Catalogue</TabsTrigger>
          {manage ? (
            <TabsTrigger value="loans">Loans</TabsTrigger>
          ) : (
            <TabsTrigger value="mine">My loans</TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="catalogue">
          <Catalogue manage={manage} />
        </TabsContent>
        {manage ? (
          <TabsContent value="loans">
            <Loans />
          </TabsContent>
        ) : (
          <TabsContent value="mine">
            <MyLoans />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

const KEYS = ["q", "loans"] as const;

function Catalogue({ manage }: { manage: boolean }) {
  const qc = useQueryClient();
  const url = useListParams(KEYS);
  const [editing, setEditing] = useState<Book | "new" | null>(null);
  const [issuing, setIssuing] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState<Book | null>(null);
  const q = useQuery({
    queryKey: ["library", "books", url.values.q, url.page],
    queryFn: () =>
      api.getPage<Book[]>("/library/books", {
        q: url.values.q || undefined,
        page: url.page,
        pageSize: 25,
      }),
  });
  const remove = useMutation({
    mutationFn: (b: Book) => api.delete(`/library/books/${b._id}`),
    onSuccess: () => {
      toast.success("Book removed.");
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, "The book could not be removed."));
      setDeleting(null);
    },
  });
  const columns: Column<Book>[] = [
    {
      key: "title",
      header: "Title",
      render: (b) => (
        <span>
          <span className="font-medium">{b.title}</span>
          <span className="text-muted-foreground block text-xs">
            {b.author || "Unknown author"}
          </span>
        </span>
      ),
    },
    { key: "category", header: "Category", render: (b) => b.category || "—" },
    {
      key: "shelf",
      header: "Shelf",
      render: (b) => b.shelf || "—",
      hideOnMobile: true,
    },
    {
      key: "available",
      header: "Available",
      render: (b) =>
        b.available > 0 ? (
          <StatusPill
            status="present"
            label={`${b.available} of ${b.copies}`}
          />
        ) : (
          <StatusPill status="absent" label={`All ${b.copies} out`} />
        ),
    },
    {
      key: "actions",
      header: "",
      render: (b) =>
        manage ? (
          <RowActions
            label={b.title}
            actions={[
              {
                label: "Issue a copy",
                icon: BookPlus,
                onSelect: () => setIssuing(b),
                hidden: b.available === 0,
              },
              { label: "Edit", icon: Pencil, onSelect: () => setEditing(b) },
              {
                label: "Remove",
                icon: Trash2,
                destructive: true,
                onSelect: () => setDeleting(b),
              },
            ]}
          />
        ) : null,
    },
  ];
  return (
    <>
      <DataCard>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
          <SearchInput
            value={url.values.q}
            onChange={(v) => url.set({ q: v })}
            placeholder="Search title, author, ISBN or category"
          />
          {manage ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add book
            </Button>
          ) : null}
        </div>
        <SimpleTable
          rows={q.data?.items}
          columns={columns}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          empty={<EmptyState title="No books found" />}
        />
        {q.data ? (
          <Pager
            page={q.data.page}
            totalPages={q.data.totalPages}
            total={q.data.total}
            onPage={url.setPage}
          />
        ) : null}
      </DataCard>
      {editing ? (
        <BookDrawer
          book={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {issuing ? (
        <IssueDrawer book={issuing} onClose={() => setIssuing(null)} />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Remove ${deleting.title}?` : ""}
        description="Books with copies on loan can't be removed."
        confirmLabel="Remove"
        pendingLabel="Removing..."
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
      />
    </>
  );
}

interface BookValues {
  title: string;
  author: string;
  isbn: string;
  category: string;
  shelf: string;
  copies: number;
}

function BookDrawer({
  book,
  onClose,
}: {
  book: Book | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<BookValues>({
    resolver: schemaResolver(book ? updateBookSchema : createBookSchema),
    defaultValues: {
      title: book?.title ?? "",
      author: book?.author ?? "",
      isbn: book?.isbn ?? "",
      category: book?.category ?? "",
      shelf: book?.shelf ?? "",
      copies: book?.copies ?? 1,
    },
  });
  const save = useMutation({
    mutationFn: (v: BookValues) =>
      book
        ? api.patch(`/library/books/${book._id}`, v)
        : api.post("/library/books", v),
    onSuccess: () => {
      toast.success(book ? "Book saved." : "Book added.");
      void qc.invalidateQueries({ queryKey: ["library"] });
      onClose();
    },
    onError: (err) => {
      if (!applyServerErrors(err, form.setError, ["title", "copies"])) {
        toast.error(errorMessage(err, "The book could not be saved."));
      }
    },
  });
  const e = form.formState.errors;
  return (
    <FormDrawer open title={book ? "Edit book" : "Add book"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
      >
        <Field label="Title" htmlFor="bk-title" error={e.title?.message}>
          <Input id="bk-title" {...form.register("title")} />
        </Field>
        <Field label="Author" htmlFor="bk-author">
          <Input id="bk-author" {...form.register("author")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="bk-cat">
            <Input
              id="bk-cat"
              placeholder="Fiction"
              {...form.register("category")}
            />
          </Field>
          <Field label="Shelf" htmlFor="bk-shelf">
            <Input
              id="bk-shelf"
              placeholder="F-12"
              {...form.register("shelf")}
            />
          </Field>
          <Field label="ISBN" htmlFor="bk-isbn">
            <Input id="bk-isbn" {...form.register("isbn")} />
          </Field>
          <Field label="Copies" htmlFor="bk-copies" error={e.copies?.message}>
            <Input
              id="bk-copies"
              type="number"
              min={0}
              {...form.register("copies", { valueAsNumber: true })}
            />
          </Field>
        </div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </form>
    </FormDrawer>
  );
}

function IssueDrawer({ book, onClose }: { book: Book; onClose: () => void }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<PersonKind>("student");
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const [dueAt, setDueAt] = useState(() =>
    new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
  );
  const issue = useMutation({
    mutationFn: () =>
      api.post("/library/loans", {
        bookId: book._id,
        borrowerType: kind,
        borrowerId: person!._id,
        dueAt,
      }),
    onSuccess: () => {
      toast.success(`${book.title} issued to ${person?.name}.`);
      void qc.invalidateQueries({ queryKey: ["library"] });
      onClose();
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The book could not be issued.")),
  });
  return (
    <FormDrawer
      open
      title="Issue a copy"
      description={`${book.title} · ${book.available} available`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <Field label="Borrower" htmlFor="is-kind">
          <Select
            id="is-kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as PersonKind);
              setPerson(null);
            }}
          >
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
            <option value="staff">Staff</option>
          </Select>
        </Field>
        <PersonSearch
          id="is-person"
          kind={kind}
          value={person}
          onChange={setPerson}
        />
        <Field label="Due back" htmlFor="is-due">
          <Input
            id="is-due"
            type="date"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
          />
        </Field>
        <Button
          onClick={() => issue.mutate()}
          disabled={!person || issue.isPending}
        >
          {issue.isPending ? "Issuing..." : "Issue"}
        </Button>
      </div>
    </FormDrawer>
  );
}

function loanColumns(
  onReturn?: (l: Loan) => void,
  pending?: boolean
): Column<Loan>[] {
  const cols: Column<Loan>[] = [
    {
      key: "book",
      header: "Book",
      render: (l) => (
        <span>
          <span className="font-medium">{l.title}</span>
          <span className="text-muted-foreground block text-xs">
            {l.author}
          </span>
        </span>
      ),
    },
    {
      key: "borrower",
      header: "Borrower",
      render: (l) => (
        <span>
          {l.borrower}
          <span className="text-muted-foreground block text-xs capitalize">
            {l.borrowerType}
          </span>
        </span>
      ),
    },
    {
      key: "issued",
      header: "Issued",
      render: (l) => formatDate(l.issuedAt),
      hideOnMobile: true,
    },
    {
      key: "due",
      header: "Due",
      render: (l) =>
        l.returnedAt ? (
          <StatusPill
            status="present"
            label={`Returned ${formatDate(l.returnedAt)}`}
          />
        ) : l.overdue ? (
          <StatusPill
            status="absent"
            label={`Overdue · ${formatDate(l.dueAt)}`}
          />
        ) : (
          formatDate(l.dueAt)
        ),
    },
  ];
  if (onReturn) {
    cols.push({
      key: "actions",
      header: "",
      render: (l) =>
        !l.returnedAt ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onReturn(l)}
            disabled={pending}
          >
            <Undo2 /> Return
          </Button>
        ) : null,
    });
  }
  return cols;
}

function Loans() {
  const qc = useQueryClient();
  const url = useListParams(KEYS);
  const status = (url.values.loans || "out") as "out" | "overdue" | "returned";
  const q = useQuery({
    queryKey: ["library", "loans", status, url.page],
    queryFn: () =>
      api.getPage<Loan[]>("/library/loans", {
        status,
        page: url.page,
        pageSize: 25,
      }),
  });
  const ret = useMutation({
    mutationFn: (l: Loan) => api.post(`/library/loans/${l._id}/return`),
    onSuccess: () => {
      toast.success("Returned.");
      void qc.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "Could not record the return.")),
  });
  return (
    <DataCard>
      <div
        className="flex flex-wrap gap-2 border-b p-4"
        role="group"
        aria-label="Filter loans"
      >
        {(["out", "overdue", "returned"] as const).map((s) => (
          <Button
            key={s}
            size="sm"
            variant={status === s ? "default" : "outline"}
            onClick={() => url.set({ loans: s === "out" ? "" : s })}
          >
            {s === "out" ? "On loan" : s === "overdue" ? "Overdue" : "Returned"}
          </Button>
        ))}
      </div>
      <SimpleTable
        rows={q.data?.items}
        columns={loanColumns((l) => ret.mutate(l), ret.isPending)}
        isLoading={q.isLoading}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        empty={<EmptyState title="No loans here" />}
      />
      {q.data ? (
        <Pager
          page={q.data.page}
          totalPages={q.data.totalPages}
          total={q.data.total}
          onPage={url.setPage}
        />
      ) : null}
    </DataCard>
  );
}

function MyLoans() {
  const q = useQuery({
    queryKey: ["library", "mine"],
    queryFn: () => api.get<Loan[]>("/library/loans/mine"),
  });
  return (
    <DataCard
      title="My loans"
      description="Books you've borrowed from the library."
    >
      <SimpleTable
        rows={q.data}
        columns={loanColumns()}
        isLoading={q.isLoading}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        empty={<EmptyState title="Nothing borrowed" />}
      />
    </DataCard>
  );
}
