// Stable invoice / receipt / payslip number generation. Avoids the obvious
// "monotonic counter per school" race by using a date + random suffix and
// relying on the schema's unique index to absorb the rare collision.

import { randomBytes } from "node:crypto";

function rand(): string {
  return randomBytes(3).toString("hex").toUpperCase();
}

function ym(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}${m}`;
}

export function invoiceNumber(d: Date = new Date()): string {
  return `INV-${ym(d)}-${rand()}`;
}

export function receiptNumber(d: Date = new Date()): string {
  return `RCT-${ym(d)}-${rand()}`;
}

export function payslipNumber(d: Date = new Date()): string {
  return `PAY-${ym(d)}-${rand()}`;
}

// Short PayBill account / bank transfer / STK AccountReference printed on an
// invoice. <= 12 characters (Daraja STK limit) and omits look-alike characters
// (0/O, 1/I) so parents can type it from an SMS or paper slip without typos.
const REF_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function paymentRef(): string {
  const bytes = randomBytes(8);
  let out = "FL";
  for (const b of bytes) out += REF_ALPHABET[b % REF_ALPHABET.length];
  return out;
}
