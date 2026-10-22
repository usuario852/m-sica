/**
 * Safe CSV cell for Excel/Google Sheets.
 * All cells are quoted and formula-like text is prefixed with an apostrophe after
 * export. This is intentionally applied only to textual cells; numeric fields are
 * emitted as numeric literals by the caller.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  // Spreadsheet applications may evaluate formulas even when the CSV field is quoted.
  // Cover whitespace/BOM before the formula marker, not just a marker at byte zero.
  if (/^[\s\uFEFF]*[=+@\-]/u.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
