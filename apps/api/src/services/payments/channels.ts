// Helpers for school-owned payment channels.
//
// Credentials are envelope-encrypted at rest and decrypted only inside server
// services. Daraja / bank callbacks carry no cryptographic signature, so each
// channel has a random secret token embedded in its callback URL, stored as a
// SHA-256 hash and checked in constant time.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { decryptIfPresent } from "@fluxlearn/db";
import type { ChannelCredentials, FeePaymentChannelDoc } from "@fluxlearn/db";

export function generateCallbackToken(): string {
  return randomBytes(24).toString("hex");
}

export function hashCallbackToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyCallbackToken(
  channel: Pick<FeePaymentChannelDoc, "callbackTokenHash">,
  token: string | undefined
): boolean {
  const expected = channel.callbackTokenHash;
  if (!expected || !token) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(hashCallbackToken(token), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function channelCredentials(
  channel: Pick<FeePaymentChannelDoc, "credentials">
): ChannelCredentials {
  if (!channel.credentials) return {};
  try {
    const plain = decryptIfPresent(channel.credentials);
    return plain ? (JSON.parse(plain) as ChannelCredentials) : {};
  } catch {
    return {};
  }
}

/** Decrypt the callback token for constructing provider callback URLs. */
export function channelCallbackToken(
  channel: Pick<FeePaymentChannelDoc, "callbackToken">
): string | null {
  return channel.callbackToken ? decryptIfPresent(channel.callbackToken) : null;
}

/** Only public payment instructions - never credentials or token hashes. */
export function publicChannel(channel: FeePaymentChannelDoc): {
  id: string;
  kind: FeePaymentChannelDoc["kind"];
  label: string;
  isActive: boolean;
  currency: string;
  paybillNumber: string | null;
  tillNumber: string | null;
  bankName: string | null;
  accountNumber: string | null;
  branch: string | null;
  swiftCode: string | null;
  instructions: string;
  stkPushEnabled: boolean;
  hasWebhook: boolean;
  webhookPath: string | null;
} {
  const creds = channelCredentials(channel);
  return {
    id: channel._id.toString(),
    kind: channel.kind,
    label: channel.label,
    isActive: channel.isActive,
    currency: channel.currency,
    paybillNumber: channel.paybillNumber,
    tillNumber: channel.tillNumber,
    bankName: channel.bankName,
    accountNumber: channel.accountNumber,
    branch: channel.branch,
    swiftCode: channel.swiftCode,
    instructions: channel.instructions,
    stkPushEnabled:
      channel.kind === "mpesa_paybill" &&
      channel.stkPushEnabled &&
      Boolean(creds.consumerKey && creds.consumerSecret && creds.passkey),
    hasWebhook: Boolean(channel.callbackTokenHash),
    webhookPath: channel.callbackTokenHash
      ? `/api/v1/payment-webhooks/${channel.kind.startsWith("mpesa") ? "mpesa" : "bank"}/${channel._id.toString()}`
      : null,
  };
}

/** Normalise what a parent types into a PayBill / bank reference. */
export function normalizeReference(value: string): string {
  return value.toUpperCase().replace(/[\s-]/gu, "");
}
