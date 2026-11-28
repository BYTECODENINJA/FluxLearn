import { Schema, type Query } from "mongoose";
import {
  encryptField,
  decryptField,
  isEncryptedField,
  type EncryptedField,
} from "../crypto.js";

// A Mongoose subdocument schema for a PII field encrypted via envelope
// encryption. Setting a plaintext string transparently encrypts it; reading
// returns the raw EncryptedField (repositories handle decryption at the
// service boundary so the audit log can stay PII-free by default).

export const EncryptedFieldSchema = new Schema<EncryptedField>(
  {
    v: { type: Number, required: true },
    keyId: { type: String, required: true },
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    ciphertext: { type: String, required: true },
    wrappedKey: {
      iv: { type: String, required: true },
      tag: { type: String, required: true },
      data: { type: String, required: true },
    },
  },
  { _id: false, versionKey: false }
);

// Helper to mark a field as PII-encrypted on a parent schema.
export function encryptedPathOptions() {
  return {
    type: EncryptedFieldSchema,
    set: (
      value: string | EncryptedField | null | undefined
    ): EncryptedField | null => {
      if (value === null || value === undefined || value === "") return null;
      if (typeof value === "string") return encryptField(value);
      if (isEncryptedField(value)) return value;
      throw new Error(
        "encrypted path expects a plaintext string or EncryptedField"
      );
    },
    default: null as EncryptedField | null,
  };
}

export function decryptIfPresent(
  value: EncryptedField | null | undefined
): string | null {
  return value ? decryptField(value) : null;
}

type UpdateQuery = Query<unknown, unknown>;

/** True for a path declared with `encryptedPathOptions()`. */
function isEncryptedPath(type: unknown): boolean {
  const sub = (type as { schema?: Schema }).schema;
  return Boolean(sub?.path("ciphertext") && sub?.path("wrappedKey.data"));
}

/**
 * The encrypted path's setter only runs when a value is assigned to a
 * document. Query updates (`updateOne`, `updateMany`, `findOneAndUpdate`)
 * cast `$set` values straight to the EncryptedField subdocument, so a
 * plaintext string fails with a CastError. This plugin encrypts plaintext –
 * and turns "" into null – in query updates too, so every route can write
 * PII the same way. Apply it to every schema that uses encryptedPathOptions().
 */
export function applyEncryptedUpdates(schema: Schema): void {
  const paths: string[] = [];
  schema.eachPath((path, type) => {
    if (isEncryptedPath(type)) paths.push(path);
  });
  if (paths.length === 0) return;

  const toStored = (value: unknown): unknown => {
    if (value === null || value === "") return null;
    if (typeof value === "string") return encryptField(value);
    return value;
  };

  function encryptUpdate(this: UpdateQuery): void {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) return;
    const top = update as Record<string, unknown>;
    const set = top.$set as Record<string, unknown> | undefined;
    for (const path of paths) {
      if (path in top) top[path] = toStored(top[path]);
      if (set && path in set) set[path] = toStored(set[path]);
    }
  }

  schema.pre("updateOne", encryptUpdate);
  schema.pre("updateMany", encryptUpdate);
  schema.pre("findOneAndUpdate", encryptUpdate);
}
