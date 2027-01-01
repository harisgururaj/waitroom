/**
 * RFC 4180 CSV helpers with spreadsheet formula-injection protection.
 */

const PHONE_LIKE = /^\+?[\d\s()-]+$/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  // Neutralise values a spreadsheet would evaluate as a formula (=, +, -, @, tab, CR),
  // while leaving plain numbers / phone numbers like "+91 98765 43210" intact.
  if (/^[=+\-@\t\r]/.test(text) && !PHONE_LIKE.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))];
  // BOM so Excel opens UTF-8 names correctly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
