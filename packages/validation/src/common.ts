import { z } from "zod";

export const objectId = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/u, "must be a 24-character hex ObjectId");

export const email = z.string().trim().toLowerCase().email();

export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s-]{7,20}$/u, "must be a valid phone number");

export const paginationQuery = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  sort: z.string().trim().optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuery>;

// Query-string flag. `z.coerce.boolean()` is `Boolean(value)`, so the string
// "false" would read as true; accept the spellings a URL actually carries.
export const queryBoolean = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((value) => value === true || value === "true" || value === "1");

// Shared password policy - used by signup, reset-password, and admin password
// updates. Messages are user-facing; client surfaces them next to the field.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const strongPassword = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`
  )
  .max(
    PASSWORD_MAX_LENGTH,
    `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`
  )
  .regex(/[A-Z]/u, "Password must contain an uppercase letter.")
  .regex(/[a-z]/u, "Password must contain a lowercase letter.")
  .regex(/\d/u, "Password must contain a digit.");

/**
 * Mirrors the strongPassword Zod schema as a list of predicates so the client
 * can render a live checklist without re-running Zod on every keystroke.
 * Keep these in sync with the schema above.
 */
export const passwordRules = [
  {
    id: "length",
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    test: (v: string) => v.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: "uppercase",
    label: "One uppercase letter",
    test: (v: string) => /[A-Z]/u.test(v),
  },
  {
    id: "lowercase",
    label: "One lowercase letter",
    test: (v: string) => /[a-z]/u.test(v),
  },
  { id: "digit", label: "One digit", test: (v: string) => /\d/u.test(v) },
] as const;

export type PasswordRuleId = (typeof passwordRules)[number]["id"];

// -- PATCH schemas ----------------------------------------------------------
// Zod 4 applies `.default()` inside `.partial()`, so `createX.partial()` would
// turn a PATCH of `{ name }` into `{ name, description: "", subjectIds: [] }`
// and silently wipe the omitted fields. Update schemas are built with
// `patchSchema()` instead: every field optional, defaults removed, strict.
type Undefaulted<T> =
  T extends z.ZodDefault<infer Inner>
    ? Inner
    : T extends z.ZodOptional<z.ZodDefault<infer Inner>>
      ? Inner
      : T extends z.ZodOptional<infer Inner>
        ? Inner
        : T;

function withoutDefault(field: z.ZodType): z.ZodType {
  if (field instanceof z.ZodDefault)
    return withoutDefault(field.unwrap() as z.ZodType);
  if (field instanceof z.ZodOptional)
    return withoutDefault(field.unwrap() as z.ZodType);
  return field;
}

export function patchSchema<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    shape[key] = withoutDefault(field as z.ZodType).optional();
  }
  return z
    .object(shape as { [K in keyof S]: z.ZodOptional<Undefaulted<S[K]>> })
    .strict();
}
