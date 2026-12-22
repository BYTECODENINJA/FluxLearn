import {
  type FieldErrors,
  type FieldValues,
  type Resolver,
} from "react-hook-form";

type RowOf<T> = T extends readonly (infer R)[] ? R : never;

// Repeating rows (bus stops, line items) usually start with one empty row so
// the form isn't blank. Rows the user left fully blank are dropped before the
// shared schema validates, so they never block saving; any other row is
// validated as usual and its errors are mapped back to the row index the user
// sees. The submitted values contain only the kept rows.
export function ignoreBlankRows<
  TValues extends FieldValues,
  K extends keyof TValues & string,
>(
  base: Resolver<TValues>,
  field: K,
  isBlank: (row: RowOf<TValues[K]>) => boolean
): Resolver<TValues> {
  return async (values, context, options) => {
    const rows = (values[field] ?? []) as RowOf<TValues[K]>[];
    const kept: number[] = [];
    rows.forEach((row, i) => {
      if (!isBlank(row)) kept.push(i);
    });
    const pruned = { ...values, [field]: kept.map((i) => rows[i]) } as TValues;
    const result = await base(pruned, context, options);
    const rowErrors = (result.errors as Record<string, unknown>)[field];
    if (!Array.isArray(rowErrors)) return result;
    const remapped: unknown[] = [];
    rowErrors.forEach((err: unknown, j: number) => {
      const original = kept[j];
      if (err && original !== undefined) remapped[original] = err;
    });
    // Row errors mean validation failed, so this is an error result.
    return {
      values: {},
      errors: { ...result.errors, [field]: remapped } as FieldErrors<TValues>,
    };
  };
}
