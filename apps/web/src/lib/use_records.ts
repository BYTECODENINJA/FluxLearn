"use client";

import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api_client";
import { errorMessage } from "@/lib/form";

export type DrawerState<T> =
  { mode: "closed" } | { mode: "create" } | { mode: "edit"; row: T };

// One drawer serves both "add" and "edit"; the form inside keys off the row.
export function useRecordDrawer<T>() {
  const [state, setState] = useState<DrawerState<T>>({ mode: "closed" });
  const close = useCallback(() => setState({ mode: "closed" }), []);
  return {
    state,
    open: state.mode !== "closed",
    editing: state.mode === "edit" ? state.row : null,
    openCreate: () => setState({ mode: "create" }),
    openEdit: (row: T) => setState({ mode: "edit", row }),
    close,
  };
}

// Delete flow: pick a row -> confirm -> DELETE -> toast -> refresh lists.
export function useDeleteRecord<T extends { _id: string }>({
  path,
  invalidate,
  noun,
  onDeleted,
}: {
  /** e.g. "/students" — the row id is appended. */
  path: string;
  /** Query-key roots to refresh after a delete. */
  invalidate: string[];
  noun: string;
  onDeleted?: (row: T) => void;
}) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<T | null>(null);
  const mutation = useMutation({
    mutationFn: (row: T) => api.delete(`${path}/${row._id}`),
    onSuccess: (_data, row) => {
      toast.success(`${noun} deleted.`);
      for (const key of invalidate)
        void qc.invalidateQueries({ queryKey: [key] });
      setTarget(null);
      onDeleted?.(row);
    },
    // Retrying will not help (e.g. "students are still enrolled"): close the
    // dialog and let the toast say why.
    onError: (err: unknown) => {
      toast.error(errorMessage(err, `Could not delete ${noun.toLowerCase()}.`));
      setTarget(null);
    },
  });
  const cancel = useCallback(() => {
    if (!mutation.isPending) setTarget(null);
  }, [mutation.isPending]);
  return {
    target,
    ask: (row: T) => setTarget(row),
    cancel,
    confirm: () => {
      if (target) mutation.mutate(target);
    },
    pending: mutation.isPending,
  };
}
