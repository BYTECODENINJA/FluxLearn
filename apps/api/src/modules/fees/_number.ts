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
