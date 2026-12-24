// Minimal RFC 4180-ish CSV writer. Avoids pulling a dependency for this.

// OWASP CSV injection: a cell that starts with one of these is read as a
// formula by Excel / Sheets / LibreOffice. Prefixing a single quote makes the
// spreadsheet show it as text. Plain numbers ("-12.50") are left alone - they
// can't run anything and must stay numeric.
const FORMULA_TRIGGERS = new Set(["=", "+", "-", "@", "\t", "\r"]);
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/u;

function neutraliseFormula(s: string): string {
  if (s.length === 0 || !FORMULA_TRIGGERS.has(s[0]!)) return s;
  if (PLAIN_NUMBER.test(s)) return s;
  return `'${s}`;
}

export function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s: string;
  if (value instanceof Date) {
    s = value.toISOString();
  } else if (typeof value === "object") {
    s = JSON.stringify(value);
  } else {
    s = String(value);
  }
  s = neutraliseFormula(s);
  if (
    s.includes(",") ||
    s.includes('"') ||
    s.includes("\n") ||
    s.includes("\r")
  ) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv<T extends Record<string, unknown>>(
  rows: T[],
  columns: { key: keyof T; header: string }[]
): string {
  const head = columns.map((c) => escapeCell(c.header)).join(",");
  const body = rows
    .map((r) => columns.map((c) => escapeCell(r[c.key])).join(","))
    .join("\n");
  return `${head}\n${body}\n`;
}
