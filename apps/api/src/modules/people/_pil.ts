// Helpers to decrypt/redact PII fields at the people-module boundary.

import { decryptIfPresent } from "@fluxlearn/db";
import type { EncryptedField } from "@fluxlearn/db";
import type { Types } from "mongoose";

interface WithPii {
  _id: Types.ObjectId;
  phone?: EncryptedField | null;
  dateOfBirth?: EncryptedField | null;
  address?: EncryptedField | null;
  toJSON: () => Record<string, unknown>;
}

export function withDecryptedPii<T extends WithPii>(
  doc: T
): Record<string, unknown> {
  const json = doc.toJSON();
  if (doc.phone) json.phone = decryptIfPresent(doc.phone);
  if (doc.dateOfBirth) {
    const dob = decryptIfPresent(doc.dateOfBirth);
    json.dateOfBirth = dob ? new Date(dob).toISOString() : null;
  }
  if (doc.address) json.address = decryptIfPresent(doc.address);
  return json;
}

// For list views: include phone but redact DOB + address (lighter PII surface).
export function withListPii<T extends WithPii>(
  doc: T
): Record<string, unknown> {
  const json = doc.toJSON();
  if (doc.phone) json.phone = decryptIfPresent(doc.phone);
  return json;
}

// Encode a Date for the encrypted-field setter (stores ISO string).
export function piiDateInput(d: Date | undefined | null): string | null {
  if (!d) return null;
  return d.toISOString();
}
