// Reading and writing CSV text (no database code, so it's easy to test).
// Handles quoted cells ("a, b"), doubled quotes (""), Windows line endings,
// and the invisible marker Excel puts at the start of saved files.

/** CSV text → rows of cells. Blank lines are dropped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/**
 * One cell for a CSV file. Text that spreadsheet apps would run as a formula
 * (starting with = + @, or - before a non-number) gets a leading ' so
 * opening an export in Excel is safe; the import removes it again.
 */
function toCell(value: string | number | null): string {
  let s = value === null ? "" : String(value);
  if (/^[=+@]/.test(s) || /^-(?![\d.])/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows → CSV text (first row is the header). */
export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map(toCell).join(",")).join("\r\n") + "\r\n";
}

/** Undo the leading ' that toCell adds. */
export const uncell = (s: string) => (/^'[=+@-]/.test(s) ? s.slice(1) : s);
