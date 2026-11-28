import { describe, it, expect, beforeAll } from "vitest";
import { randomBytes } from "node:crypto";
import {
  encryptField,
  decryptField,
  isEncryptedField,
  EncryptionError,
  _resetMasterKeyCacheForTests,
} from "../crypto";

beforeAll(() => {
  process.env.ENCRYPTION_MASTER_KEY = randomBytes(32).toString("base64");
  _resetMasterKeyCacheForTests();
});

describe("crypto / envelope encryption", () => {
  it("round-trips a string", () => {
    const blob = encryptField("+1 415 555 0100");
    expect(decryptField(blob)).toBe("+1 415 555 0100");
  });

  it("produces different ciphertexts for identical inputs (random IV + data key)", () => {
    const a = encryptField("hello");
    const b = encryptField("hello");
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.wrappedKey.data).not.toBe(b.wrappedKey.data);
    expect(decryptField(a)).toBe("hello");
    expect(decryptField(b)).toBe("hello");
  });

  it("isEncryptedField narrows correctly", () => {
    expect(isEncryptedField(null)).toBe(false);
    expect(isEncryptedField("string")).toBe(false);
    expect(isEncryptedField({ v: 1 })).toBe(false);
    expect(isEncryptedField(encryptField("x"))).toBe(true);
  });

  it("throws on tampered ciphertext", () => {
    const blob = encryptField("secret");
    const tampered = {
      ...blob,
      ciphertext: Buffer.from("xxxxxxxx", "utf8").toString("base64"),
    };
    expect(() => decryptField(tampered)).toThrow();
  });

  it("throws if master key is missing", () => {
    const saved = process.env.ENCRYPTION_MASTER_KEY;
    delete process.env.ENCRYPTION_MASTER_KEY;
    _resetMasterKeyCacheForTests();
    try {
      expect(() => encryptField("x")).toThrow(EncryptionError);
    } finally {
      process.env.ENCRYPTION_MASTER_KEY = saved;
      _resetMasterKeyCacheForTests();
    }
  });
});
