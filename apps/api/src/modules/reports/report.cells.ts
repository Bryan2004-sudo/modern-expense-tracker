/** No user input becomes an Excel formula, hyperlink, PDF URL, image, or path. */
export function safeReportText(value: string): string {
  // eslint-disable-next-line no-control-regex -- Intentionally strip report control characters while retaining tab, LF, and CR.
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}
export function spreadsheetText(value: string): string {
  const text = safeReportText(value);
  // Belt-and-braces protection for later CSV copy/paste, in addition to ExcelJS
  // storing these as string cells rather than { formula: ... } objects.
  return /^\s*[=+@-]/.test(text) ? `'${text}` : text;
}
export function spreadsheetMoney(value: string): number | string {
  if (!value) return '';
  if (!/^-?\d+\.\d{4}$/.test(value)) throw new RangeError('Expected canonical money.');
  const numeric = Number(value);
  const digits = value.replace(/[-.]/g, '').replace(/^0+/, '').length;
  // Excel has a 15 significant-digit numeric limit. Preserve exact values as
  // text when they cannot make a safe round trip instead of silently rounding.
  return digits <= 15 && Number.isFinite(numeric) && numeric.toFixed(4) === value ? numeric : value;
}
