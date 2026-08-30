/**
 * Date normalization for monday.com board data.
 *
 * Data sources can produce dates in multiple formats:
 *  - ISO strings: "2024-03-15"
 *  - Excel serial numbers (stored as numbers in monday text fields): e.g. "46079"
 *  - DD/MM/YYYY or MM/YYYY
 *  - Empty strings or null
 *
 * We NEVER silently coerce parse failures to null without tracking them.
 */

import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

// Excel date serial: days since 1899-12-30 (Excel's epoch).
// Excel incorrectly treats 1900 as a leap year, hence -2 offset at epoch.
const EXCEL_EPOCH = dayjs('1899-12-30');
const EXCEL_SERIAL_MIN = 25000; // ~1968 — below this it's not a date
const EXCEL_SERIAL_MAX = 60000; // ~2064 — above this it's not a date

export type DateParseResult = {
  date: Date | null;
  parseFailure: boolean;
  rawValue: string;
  parseMethod: string | null;
};

const DATE_FORMATS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'D/M/YYYY',
  'MM/YYYY',
  'YYYY-MM-DDTHH:mm:ss',
  'YYYY-MM-DDTHH:mm:ssZ',
];

/**
 * Parse a raw string value into a DateParseResult.
 * Tracks exactly what happened — the caller decides what to do with failures.
 */
export function parseDate(raw: string | null | undefined): DateParseResult {
  const rawValue = raw?.trim() ?? '';

  if (!rawValue || rawValue === '' || rawValue === 'null' || rawValue === '-') {
    return { date: null, parseFailure: false, rawValue, parseMethod: null };
  }

  // Excel serial number: numeric string in the valid range
  const asNumber = parseFloat(rawValue);
  if (!isNaN(asNumber) && Number.isFinite(asNumber) && asNumber > EXCEL_SERIAL_MIN && asNumber < EXCEL_SERIAL_MAX) {
    const d = EXCEL_EPOCH.add(Math.floor(asNumber), 'day');
    if (d.isValid()) {
      return { date: d.toDate(), parseFailure: false, rawValue, parseMethod: 'excel_serial' };
    }
  }

  // Try ISO and common formats
  for (const fmt of DATE_FORMATS) {
    const d = dayjs(rawValue, fmt, true);
    if (d.isValid()) {
      return { date: d.toDate(), parseFailure: false, rawValue, parseMethod: fmt };
    }
  }

  // Lenient fallback — dayjs auto-detect
  const d = dayjs(rawValue);
  if (d.isValid()) {
    return { date: d.toDate(), parseFailure: false, rawValue, parseMethod: 'dayjs_auto' };
  }

  // Could not parse — track as failure, never silently default
  return { date: null, parseFailure: true, rawValue, parseMethod: null };
}

/**
 * Parse a numeric financial value from a string.
 * Returns null (never 0) for empty/unparseable values.
 */
export function parseAmount(raw: string | null | undefined): number | null {
  const str = raw?.trim() ?? '';
  if (!str || str === '' || str === '-' || str === 'null') return null;

  const n = parseFloat(str.replace(/,/g, ''));
  if (isNaN(n) || !isFinite(n)) return null;

  return n;
}

/**
 * Format a Date as YYYY-MM-DD for display / comparisons.
 */
export function formatDate(d: Date | null): string {
  if (!d) return 'N/A';
  return dayjs(d).format('YYYY-MM-DD');
}

/**
 * Get quarter string from a date: e.g. "Q1 FY2025"
 * Assuming Indian fiscal year (April–March).
 */
export function getQuarterLabel(d: Date): string {
  const m = dayjs(d).month(); // 0-indexed
  const year = dayjs(d).year();
  const fy = m >= 3 ? year : year - 1; // FY starts in April
  const q = m >= 3 ? Math.floor((m - 3) / 3) + 1 : 4;
  return `Q${q} FY${fy}-${(fy + 1).toString().slice(2)}`;
}

/**
 * Get month label: e.g. "Apr 2024"
 */
export function getMonthLabel(d: Date): string {
  return dayjs(d).format('MMM YYYY');
}
