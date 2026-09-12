import type { TransactionDraft } from '@expense-tracker/contracts';
import { parseCalendarDate } from '@expense-tracker/contracts';
export interface ReceiptSuggestion {
  draft: TransactionDraft;
  merchant: string | null;
  rawText: string;
}
function canonicalAmount(raw: string): string | null {
  let text = raw.trim().replace(/\s/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d{1,4})?$/.test(text)) text = text.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+,\d{2}$/.test(text)) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d{2}$/.test(text)) text = text.replace(',', '.');
  else if (!/^\d+(\.\d{1,4})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  if (whole.length > 15) return null;
  if (BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, '0')) <= 0n) return null;
  return `${BigInt(whole)}.${fraction.padEnd(4, '0')}`;
}
function validDate(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  try {
    parseCalendarDate(iso);
    return iso >= '1900-01-01' && iso <= '9998-12-31' ? iso : null;
  } catch {
    return null;
  }
}
/** Rules deliberately leave uncertain fields blank instead of inventing data. */
export function parseReceipt(text: string): ReceiptSuggestion {
  const warnings = ['Review every suggested field. Receipt recognition can be wrong.'];
  // eslint-disable-next-line no-control-regex -- Intentionally remove NUL characters from OCR text before parsing.
  const rawText = text.slice(0, 30000).replace(/\u0000/g, '');
  if (text.length > rawText.length)
    warnings.push('Only the first 30,000 characters were examined.');
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const totals: string[] = [];
  for (const line of lines) {
    if (!/^(?:grand\s+total|amount\s+(?:due|paid)|total(?:\s+(?:due|amount))?)\b/i.test(line))
      continue;
    if (/\b(?:savings|discount|tax|items|quantity|cash|change|tendered|vat)\b/i.test(line))
      continue;
    const tail = line.replace(
      /^(?:grand\s+total|amount\s+(?:due|paid)|total(?:\s+(?:due|amount))?)\s*[:=]?\s*/i,
      '',
    );
    if (/-\s*\d|\(\s*\d/.test(tail)) {
      warnings.push('A negative total needs manual review.');
      continue;
    }
    const tokens = tail.match(/\d[\d.,]*/g) ?? [];
    if (tokens.length !== 1) continue;
    const amount = canonicalAmount(tokens[0]);
    if (amount) totals.push(amount);
  }
  const uniqueTotals = [...new Set(totals)];
  if (!uniqueTotals.length)
    warnings.push('No unambiguous labelled total was found. Enter the amount manually.');
  else if (uniqueTotals.length > 1)
    warnings.push('Different totals were found. Choose the correct amount manually.');
  const currencies = new Set<string>();
  for (const code of ['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'SGD', 'HKD'])
    if (new RegExp(`\\b${code}\\b`, 'i').test(rawText)) currencies.add(code);
  if (rawText.includes('₱')) currencies.add('PHP');
  if (rawText.includes('€')) currencies.add('EUR');
  if (rawText.includes('£')) currencies.add('GBP');
  if (currencies.size !== 1)
    warnings.push('Confirm the receipt currency; a bare $ symbol does not identify a currency.');
  const dates = new Set<string>();
  let ambiguous = false;
  for (const match of rawText.matchAll(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/g)) {
    const value = validDate(match[1], match[2], match[3]);
    if (value) dates.add(value);
  }
  for (const match of rawText.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)) {
    const a = Number(match[1]),
      b = Number(match[2]);
    if (a <= 12 && b <= 12 && a !== b) {
      ambiguous = true;
      continue;
    }
    const value =
      a > 12 ? validDate(match[3], match[2], match[1]) : validDate(match[3], match[1], match[2]);
    if (value) dates.add(value);
  }
  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
  ];
  for (const match of rawText.matchAll(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b/gi,
  )) {
    const value = validDate(
      match[3],
      String(months.indexOf(match[1].slice(0, 3).toLowerCase()) + 1),
      match[2],
    );
    if (value) dates.add(value);
  }
  if (ambiguous || dates.size !== 1)
    warnings.push('The receipt date is missing or ambiguous. Select the correct date.');
  const merchant =
    lines
      .slice(0, 4)
      .find(
        (line) =>
          /[a-z]{3}/i.test(line) &&
          !/\b(?:receipt|invoice|date|tin|tel|total|vat|tax)\b/i.test(line) &&
          !/\d{5}/.test(line),
      )
      ?.slice(0, 100) ?? null;
  return {
    rawText,
    merchant,
    draft: {
      source: 'RECEIPT',
      type: 'EXPENSE',
      ...(uniqueTotals.length === 1 ? { amount: uniqueTotals[0] } : {}),
      ...(currencies.size === 1 ? { currencyCode: [...currencies][0] } : {}),
      ...(!ambiguous && dates.size === 1 ? { occurredOn: [...dates][0] } : {}),
      ...(merchant ? { notes: `Purchase at ${merchant}` } : {}),
      warnings: warnings.slice(0, 10),
    },
  };
}
