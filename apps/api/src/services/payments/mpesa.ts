// Safaricom Daraja client for school-owned M-Pesa credentials.
//
// Each school brings its own PayBill / Till and Daraja app credentials; this
// service never uses a platform-level M-Pesa account and never logs secrets.
// Reference: Daraja OAuth, Lipa Na M-Pesa Online (STK Push), C2B Register URL.

import type { ChannelCredentials } from "@fluxlearn/db";
import { AppError } from "../../utils/envelope.js";

export type MpesaEnvironment = "sandbox" | "production";

const BASE_URL: Record<MpesaEnvironment, string> = {
  sandbox: "https://sandbox.safaricom.co.ke",
  production: "https://api.safaricom.co.ke",
};

const TIMEOUT_MS = 8_000;

function darajaBase(env: MpesaEnvironment): string {
  return BASE_URL[env] ?? BASE_URL.sandbox;
}

function nairobiTimestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}${get("month")}${get("day")}${get("hour")}${get("minute")}${get("second")}`;
}

export function normalizeKenyanPhone(phone: string): string {
  const digits = phone.replace(/\D/gu, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 10)
    return `254${digits.slice(1)}`;
  if (digits.length === 9) return `254${digits}`;
  throw new AppError(
    "VALIDATION_ERROR",
    "Phone must be a Kenyan mobile number (07XXXXXXXX or +2547XXXXXXXX).",
    400
  );
}

async function callDaraja<T>(url: string, init: RequestInit): Promise<T> {
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`Unexpected response (${res.status})`);
    }
    if (!res.ok) {
      throw new Error(
        typeof body.errorMessage === "string"
          ? body.errorMessage
          : `HTTP ${res.status}`
      );
    }
    return body as T;
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Daraja request failed";
    throw new AppError(
      "INTERNAL_ERROR",
      `M-Pesa provider error: ${reason.slice(0, 160)}`,
      502
    );
  }
}

export async function getAccessToken(
  creds: ChannelCredentials,
  env: MpesaEnvironment
): Promise<string> {
  if (!creds.consumerKey || !creds.consumerSecret) {
    throw new AppError(
      "CONFLICT",
      "Daraja consumer key and secret are not configured on this channel.",
      409
    );
  }
  const basic = Buffer.from(
    `${creds.consumerKey}:${creds.consumerSecret}`
  ).toString("base64");
  const res = await callDaraja<{ access_token?: string }>(
    `${darajaBase(env)}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${basic}` } }
  );
  if (!res.access_token) {
    throw new AppError(
      "INTERNAL_ERROR",
      "M-Pesa OAuth returned no token.",
      502
    );
  }
  return res.access_token;
}

export interface StkPushInput {
  creds: ChannelCredentials;
  env: MpesaEnvironment;
  shortcode: string;
  amount: number;
  phone: string;
  accountReference: string;
  callbackUrl: string;
  transactionDesc?: string;
}

export interface StkPushResponse {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
  ResponseDescription: string;
  CustomerMessage: string;
}

export async function initiateStkPush(
  input: StkPushInput
): Promise<StkPushResponse> {
  if (!input.creds.passkey) {
    throw new AppError(
      "CONFLICT",
      "Daraja Lipa Na M-Pesa passkey is not configured on this channel.",
      409
    );
  }
  const token = await getAccessToken(input.creds, input.env);
  const timestamp = nairobiTimestamp();
  const password = Buffer.from(
    `${input.shortcode}${input.creds.passkey}${timestamp}`
  ).toString("base64");
  return callDaraja<StkPushResponse>(
    `${darajaBase(input.env)}/mpesa/stkpush/v1/processrequest`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: input.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.round(input.amount),
        PartyA: normalizeKenyanPhone(input.phone),
        PartyB: input.shortcode,
        PhoneNumber: normalizeKenyanPhone(input.phone),
        CallBackURL: input.callbackUrl,
        AccountReference: input.accountReference.slice(0, 12),
        TransactionDesc: (input.transactionDesc ?? "School fees").slice(0, 13),
      }),
    }
  );
}

export interface RegisterC2bUrlsInput {
  creds: ChannelCredentials;
  env: MpesaEnvironment;
  shortcode: string;
  confirmationUrl: string;
  validationUrl?: string;
}

export async function registerC2bUrls(
  input: RegisterC2bUrlsInput
): Promise<Record<string, unknown>> {
  const token = await getAccessToken(input.creds, input.env);
  return callDaraja(`${darajaBase(input.env)}/mpesa/c2b/v2/registerurl`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ShortCode: input.shortcode,
      ResponseType: "Completed",
      ConfirmationURL: input.confirmationUrl,
      ValidationURL: input.validationUrl ?? input.confirmationUrl,
    }),
  });
}

export async function queryStkStatus(
  creds: ChannelCredentials,
  env: MpesaEnvironment,
  shortcode: string,
  checkoutRequestId: string
): Promise<Record<string, unknown>> {
  if (!creds.passkey) {
    throw new AppError("CONFLICT", "Daraja passkey not configured.", 409);
  }
  const token = await getAccessToken(creds, env);
  const timestamp = nairobiTimestamp();
  const password = Buffer.from(
    `${shortcode}${creds.passkey}${timestamp}`
  ).toString("base64");
  return callDaraja(`${darajaBase(env)}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });
}
