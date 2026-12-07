import { zodResolver } from "@hookform/resolvers/zod";
import type {
  FieldValues,
  Path,
  Resolver,
  UseFormSetError,
} from "react-hook-form";
import type { z } from "zod";
import { ApiError } from "./api_client";

// Validate a form with a shared @fluxlearn/validation schema. Form fields hold
// what the inputs produce (strings from <input type="date">, etc.); the schema
// parses and coerces them. @hookform/resolvers types the resolver by the
// schema's input/output, which deliberately differ from the form's field
// types, so the resolver is typed to the form here, in one place.
export function schemaResolver<TValues extends FieldValues>(
  schema: z.ZodType<unknown, FieldValues>
): Resolver<TValues> {
  return zodResolver(schema) as unknown as Resolver<TValues>;
}

// An empty <input> yields "". Optional Zod fields with a format (phone, email,
// coerced dates) reject "", so blank optional inputs must become undefined.
// Use as `register("phone", { setValueAs: blankToUndefined })`.
export function blankToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

// ISO timestamp -> the YYYY-MM-DD an <input type="date"> expects.
export function toDateInput(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

interface FlattenedZod {
  fieldErrors?: Record<string, string[] | undefined>;
}

// Map the API's VALIDATION_ERROR details (Zod `flatten()`) onto form fields so
// the message lands next to the input. Returns true when anything was mapped.
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[]
): boolean {
  if (!(err instanceof ApiError) || err.code !== "VALIDATION_ERROR")
    return false;
  const details = err.details as FlattenedZod | undefined;
  const fieldErrors = details?.fieldErrors ?? {};
  let mapped = false;
  for (const field of fields) {
    const message = fieldErrors[field as string]?.[0];
    if (message) {
      setError(field, { type: "server", message });
      mapped = true;
    }
  }
  return mapped;
}

export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}
