// Envelope encryption for PII fields.
//
// Each record gets its own 32-byte data key. The data key encrypts the field
// value with AES-256-GCM. The data key itself is encrypted with the master
// key (also AES-256-GCM). The serialised blob contains both, plus `keyId` so
// a future master-key rotation can re-wrap without re-encrypting payloads.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;

export class EncryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionError";
  }
}

export interface EncryptedField {
  v: 1;
  keyId: string;
  iv: string;
  tag: string;
  ciphertext: string;
  wrappedKey: { iv: string; tag: string; data: string };
}

let masterKeyCache: { keyId: string; key: Buffer } | null = null;

function getMasterKey(): { keyId: string; key: Buffer } {
  if (masterKeyCache) return masterKeyCache;
  const raw = process.env.ENCRYPTION_MASTER_KEY;
  if (!raw) throw new EncryptionError("missing ENCRYPTION_MASTER_KEY");
  const key = Buffer.from(raw, "base64");
  if (key.length !== KEY_BYTES) {
    throw new EncryptionError(
      `ENCRYPTION_MASTER_KEY must decode to ${KEY_BYTES} bytes (got ${key.length})`
    );
  }
  // First eight bytes of the master key (hex) form a stable, opaque keyId.
  const keyId = key.subarray(0, 8).toString("hex");
  masterKeyCache = { keyId, key };
  return masterKeyCache;
}

// For tests: clear the cache so a swapped env var takes effect.
export function _resetMasterKeyCacheForTests(): void {
  masterKeyCache = null;
}

function aesGcmEncrypt(
  key: Buffer,
  plaintext: Buffer
): { iv: Buffer; tag: Buffer; data: Buffer } {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const data = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { iv, tag, data };
}

function aesGcmDecrypt(
  key: Buffer,
  iv: Buffer,
  tag: Buffer,
  ciphertext: Buffer
): Buffer {
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encryptField(value: string): EncryptedField {
  if (typeof value !== "string") {
    throw new EncryptionError("encryptField expects a string");
  }
  const { keyId, key: masterKey } = getMasterKey();
  const dataKey = randomBytes(KEY_BYTES);
  const payload = aesGcmEncrypt(dataKey, Buffer.from(value, "utf8"));
  const wrapped = aesGcmEncrypt(masterKey, dataKey);

  return {
    v: 1,
    keyId,
    iv: payload.iv.toString("base64"),
    tag: payload.tag.toString("base64"),
    ciphertext: payload.data.toString("base64"),
    wrappedKey: {
      iv: wrapped.iv.toString("base64"),
      tag: wrapped.tag.toString("base64"),
      data: wrapped.data.toString("base64"),
    },
  };
}

export function decryptField(blob: EncryptedField): string {
  const { key: masterKey, keyId } = getMasterKey();
  if (blob.keyId !== keyId) {
    throw new EncryptionError(
      `key rotation required: payload encrypted with keyId=${blob.keyId}, current=${keyId}`
    );
  }
  const dataKey = aesGcmDecrypt(
    masterKey,
    Buffer.from(blob.wrappedKey.iv, "base64"),
    Buffer.from(blob.wrappedKey.tag, "base64"),
    Buffer.from(blob.wrappedKey.data, "base64")
  );
  const plain = aesGcmDecrypt(
    dataKey,
    Buffer.from(blob.iv, "base64"),
    Buffer.from(blob.tag, "base64"),
    Buffer.from(blob.ciphertext, "base64")
  );
  return plain.toString("utf8");
}

export function isEncryptedField(value: unknown): value is EncryptedField {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.v === 1 &&
    typeof v.keyId === "string" &&
    typeof v.iv === "string" &&
    typeof v.tag === "string" &&
    typeof v.ciphertext === "string" &&
    typeof v.wrappedKey === "object"
  );
}

// Convenience for redaction in logs/audit: never log the encrypted blob.
export const REDACTED_PII = "[PII]" as const;
