import * as XLSX from 'xlsx';
import {
  CategoryCatalog,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  DATE_REGEX,
  MAX_AMOUNT,
  MAX_CATEGORY_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_PAYMENT_METHOD_LENGTH,
  MAX_TITLE_LENGTH,
  normalizeCategoryName,
  normalizePaymentMethodName,
  roundMoney,
} from './finance';

export const MAX_IMPORT_ROWS = 300;

export interface ParsedSheet {
  name: string;
  rawRows: unknown[][];
  headerRowIndex: number;
  headers: string[];
  dataRows: unknown[][];
}

export interface ParsedWorkbook {
  fileName: string;
  sheets: ParsedSheet[];
}

export type AmountMode = 'single' | 'split';
export type SignConvention = 'negative_is_expense' | 'positive_is_expense';

export interface ColumnMapping {
  amountMode: AmountMode;
  dateCol: number | null;
  titleCol: number | null;
  amountCol: number | null;
  inflowCol: number | null;
  outflowCol: number | null;
  typeCol: number | null;
  categoryCol: number | null;
  paymentMethodCol: number | null;
  noteCol: number | null;
  signConvention: SignConvention;
}

export interface ImportPreviewRow {
  rowId: string;
  sourceRowNumber: number;
  selected: boolean;
  type: TransactionType;
  title: string;
  amount: number;
  category: string;
  paymentMethod?: string;
  date: string;
  note?: string;
  isDuplicate: boolean;
  isNewCategory: boolean;
  issues: string[];
}

export interface ImportPreviewResult {
  rows: ImportPreviewRow[];
  skippedSummaryCount: number;
  skippedBlankCount: number;
  duplicateCount: number;
  invalidCount: number;
  truncatedCount: number;
  newCategoriesByType: Record<TransactionType, string[]>;
}

const HEADER_KEYWORDS = [
  'date',
  'time',
  'posted',
  'description',
  'merchant',
  'payee',
  'details',
  'item',
  'title',
  'memo',
  'note',
  'amount',
  'value',
  'total',
  'debit',
  'credit',
  'inflow',
  'outflow',
  'income',
  'expense',
  'deposit',
  'withdrawal',
  'category',
  'type',
  'cashflow',
  'payment',
  'method',
  'mode',
];

const SUMMARY_ROW_REGEX =
  /^(total|grand total|subtotal|sub-total|ending balance|opening balance|beginning balance|closing balance|balance forward|balance brought forward|net total|net cashflow|summary)$/i;

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value).trim();
}

function isRowEmpty(row: unknown[] | undefined): boolean {
  if (!row || row.length === 0) return true;
  return row.every((cell) => cellToString(cell) === '');
}

export function detectHeaderRowIndex(rawRows: unknown[][]): number {
  const limit = Math.min(rawRows.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = rawRows[i];
    if (isRowEmpty(row)) continue;

    let nonEmptyTextCells = 0;
    let keywordHits = 0;

    for (const cell of row) {
      const text = cellToString(cell).toLowerCase();
      if (!text) continue;
      // Ignore cells that look purely numeric when scoring header candidates
      if (!/^[\d$€£₱,.\-+()\s/%]+$/.test(text)) {
        nonEmptyTextCells++;
      }
      if (HEADER_KEYWORDS.some((kw) => text === kw || text.includes(kw))) {
        keywordHits++;
      }
    }

    const score = keywordHits * 4 + nonEmptyTextCells;
    if (score > bestScore && nonEmptyTextCells >= 2) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function extractSheetAtHeader(
  name: string,
  rawRows: unknown[][],
  headerRowIndex: number,
): ParsedSheet {
  const safeHeaderIdx = Math.max(0, Math.min(headerRowIndex, Math.max(0, rawRows.length - 1)));
  const headerRow = rawRows[safeHeaderIdx] ?? [];
  const maxCols = rawRows.reduce((max, r) => Math.max(max, r?.length ?? 0), headerRow.length);

  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    const label = cellToString(headerRow[c]);
    headers.push(label || `Column ${c + 1}`);
  }

  const dataRows = rawRows.slice(safeHeaderIdx + 1);
  return {
    name,
    rawRows,
    headerRowIndex: safeHeaderIdx,
    headers,
    dataRows,
  };
}

export function parseWorkbookBuffer(buffer: ArrayBuffer, fileName: string): ParsedWorkbook {
  const wb = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    raw: true,
  });

  const sheets: ParsedSheet[] = [];
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: true,
    });
    if (rawRows.length === 0) continue;
    const headerRowIndex = detectHeaderRowIndex(rawRows);
    sheets.push(extractSheetAtHeader(sheetName, rawRows, headerRowIndex));
  }

  return { fileName, sheets };
}

function formatYmd(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseExcelSerialDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 75000) return null;
  // Excel epoch with 1900 leap-year offset: serial 25569 = 1970-01-01
  const utcMs = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000;
  const d = new Date(utcMs);
  if (Number.isNaN(d.getTime())) return null;
  return formatYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function parseFlexibleDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatYmd(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }

  // Excel serial date (roughly 1954 through 2105)
  if (typeof value === 'number') {
    const fromSerial = parseExcelSerialDate(value);
    if (fromSerial) return fromSerial;
  }

  const text = cellToString(value);
  if (!text) return null;

  // Numeric string Excel serial date
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const fromSerial = parseExcelSerialDate(Number(text));
    if (fromSerial) return fromSerial;
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time suffix)
  const isoMatch = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return formatYmd(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Slash or dash numeric: MM/DD/YYYY or DD/MM/YYYY or M/D/YY
  const slashMatch = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s.*)?$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;

    // Auto-disambiguate DD/MM vs MM/DD when first > 12
    if (first > 12 && second <= 12) {
      return formatYmd(year, second, first);
    }
    return formatYmd(year, first, second);
  }

  // "Dec 15, 2026" or "December 15 2026"
  const monthFirstMatch = text.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/i);
  if (monthFirstMatch) {
    const month = MONTH_NAME_MAP[monthFirstMatch[1].toLowerCase()];
    let year = Number(monthFirstMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (month) return formatYmd(year, month, Number(monthFirstMatch[2]));
  }

  // "15 Dec 2026" or "15-Dec-2026"
  const dayFirstMatch = text.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s,-]+(\d{2,4})$/i);
  if (dayFirstMatch) {
    const month = MONTH_NAME_MAP[dayFirstMatch[2].toLowerCase()];
    let year = Number(dayFirstMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (month) return formatYmd(year, month, Number(dayFirstMatch[1]));
  }

  return null;
}

export function parseFlexibleAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? roundMoney(value) : null;
  }

  let text = cellToString(value);
  if (!text || text === '-' || text === '—' || text === 'N/A') return null;

  // Accounting parentheses: ($120.50) => negative
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }

  // Normalize unicode minus signs and trailing minus
  text = text.replace(/[\u2212\u2013\u2014]/g, '-');
  if (text.endsWith('-')) {
    negative = true;
    text = text.slice(0, -1).trim();
  }
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1).trim();
  } else if (text.startsWith('+')) {
    text = text.slice(1).trim();
  }

  // Strip currency codes/symbols and spaces
  text = text.replace(/\b(USD|EUR|GBP|CAD|AUD|PHP|SGD|JPY)\b/gi, '');
  text = text.replace(/[$€£₱¥,\s]/g, '');

  if (!text || !/^\d+(\.\d+)?$/.test(text)) return null;
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return null;
  return roundMoney(negative ? -parsed : parsed);
}

export function normalizeImportedType(value: unknown): TransactionType | null {
  const text = cellToString(value).toLowerCase();
  if (!text) return null;
  if (
    /\b(saving|savings|reserve|emergency fund|piggy|goal)\b/.test(text)
  ) {
    return 'savings';
  }
  if (
    /\b(inflow|income|credit|cr|deposit|salary|payroll|revenue|earned|money in|in)\b/.test(text)
  ) {
    return 'inflow';
  }
  if (
    /\b(outflow|expense|expenses|debit|dr|withdrawal|spend|spent|payment|purchase|bill|money out|out)\b/.test(
      text,
    )
  ) {
    return 'outflow';
  }
  return null;
}

export function autoDetectColumnMapping(
  headers: readonly string[],
  sampleRows: readonly unknown[][],
): ColumnMapping {
  const normalized = headers.map((h) => h.trim().toLowerCase());
  const used = new Set<number>();

  const findHeader = (patterns: RegExp[]): number | null => {
    for (const pattern of patterns) {
      const idx = normalized.findIndex((h, i) => !used.has(i) && pattern.test(h));
      if (idx !== -1) {
        used.add(idx);
        return idx;
      }
    }
    return null;
  };

  let dateCol = findHeader([
    /^date$/,
    /trans(action)?\s*date/,
    /post(ed)?\s*date/,
    /\bdate\b/,
    /\bday\b/,
  ]);

  let titleCol = findHeader([
    /^(description|merchant|payee|title|item|name)$/,
    /(description|merchant|payee|vendor|particulars|details|narrative)/,
  ]);

  const inflowCol = findHeader([
    /^(inflow|income|credit|deposit|money\s*in|cash\s*in)$/,
    /(credit|deposit|inflow|income|money\s*in|cash\s*in|received)/,
  ]);

  const outflowCol = findHeader([
    /^(outflow|expense|debit|withdrawal|money\s*out|cash\s*out)$/,
    /(debit|withdrawal|outflow|expense|money\s*out|cash\s*out|spent|paid)/,
  ]);

  const typeCol = findHeader([
    /^(type|cashflow\s*type|flow|kind|direction|dr\/cr|transaction\s*type)$/,
    /\b(type|cashflow|direction)\b/,
  ]);

  const categoryCol = findHeader([
    /^(category|cat|group|budget\s*category)$/,
    /\b(category|bucket|tag)\b/,
  ]);

  const paymentMethodCol = findHeader([
    /^(payment\s*method|mode\s*of\s*payment|payment\s*mode|paid\s*via|paid\s*by|method|mop)$/,
    /(payment\s*method|payment\s*mode|mode\s*of\s*payment|paid\s*(via|by|with)|wallet|card)/,
  ]);

  const noteCol = findHeader([
    /^(note|notes|memo|remarks|comment|comments)$/,
    /\b(note|memo|remark|comment)\b/,
  ]);

  let amountCol: number | null = null;
  let amountMode: AmountMode = 'single';

  if (inflowCol !== null && outflowCol !== null) {
    amountMode = 'split';
  } else {
    // Release a lone inflow/outflow hit if a clearer general amount column doesn't exist
    amountCol = findHeader([
      /^(amount|value|sum|total|cost|price)$/,
      /\b(amount|value|cost|price|usd|php|eur|gbp)\b/,
    ]);
    if (amountCol === null) {
      if (outflowCol !== null) {
        amountCol = outflowCol;
      } else if (inflowCol !== null) {
        amountCol = inflowCol;
      }
    }
  }

  // Fallback heuristics based on sample values if headers were unnamed or ambiguous
  const sample = sampleRows.slice(0, 20);
  if (dateCol === null) {
    let bestCol: number | null = null;
    let bestHits = 0;
    for (let c = 0; c < headers.length; c++) {
      if (used.has(c)) continue;
      const hits = sample.reduce((acc, r) => acc + (parseFlexibleDate(r?.[c]) ? 1 : 0), 0);
      if (hits > bestHits && hits >= Math.max(1, Math.floor(sample.length * 0.4))) {
        bestHits = hits;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      dateCol = bestCol;
      used.add(bestCol);
    }
  }

  if (amountMode === 'single' && amountCol === null) {
    let bestCol: number | null = null;
    let bestHits = 0;
    for (let c = 0; c < headers.length; c++) {
      if (used.has(c)) continue;
      const hits = sample.reduce((acc, r) => {
        if (parseFlexibleDate(r?.[c])) return acc;
        const amt = parseFlexibleAmount(r?.[c]);
        return acc + (amt !== null && amt !== 0 ? 1 : 0);
      }, 0);
      if (hits > bestHits && hits >= Math.max(1, Math.floor(sample.length * 0.4))) {
        bestHits = hits;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      amountCol = bestCol;
      used.add(bestCol);
    }
  }

  if (titleCol === null) {
    let bestCol: number | null = null;
    let bestScore = 0;
    for (let c = 0; c < headers.length; c++) {
      if (used.has(c)) continue;
      const textHits = sample.reduce((acc, r) => {
        const s = cellToString(r?.[c]);
        if (!s || parseFlexibleAmount(s) !== null || parseFlexibleDate(s) !== null) return acc;
        return acc + 1;
      }, 0);
      if (textHits > bestScore) {
        bestScore = textHits;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      titleCol = bestCol;
      used.add(bestCol);
    }
  }

  // Decide sign convention for single-amount mode
  let signConvention: SignConvention = 'positive_is_expense';
  if (amountMode === 'single' && amountCol !== null) {
    let hasNegative = false;
    let hasPositive = false;
    for (const r of sample) {
      const amt = parseFlexibleAmount(r?.[amountCol]);
      if (amt !== null) {
        if (amt < 0) hasNegative = true;
        if (amt > 0) hasPositive = true;
      }
    }
    if (hasNegative && hasPositive) {
      signConvention = 'negative_is_expense';
    } else if (hasNegative) {
      signConvention = 'negative_is_expense';
    }
  }

  return {
    amountMode,
    dateCol,
    titleCol,
    amountCol,
    inflowCol: amountMode === 'split' ? inflowCol : null,
    outflowCol: amountMode === 'split' ? outflowCol : null,
    typeCol,
    categoryCol,
    paymentMethodCol,
    noteCol,
    signConvention,
  };
}

function findMatchingCatalogCategory(
  rawCategory: string,
  catalogList: readonly string[],
): string | null {
  const clean = normalizeCategoryName(rawCategory);
  if (!clean) return null;
  const match = catalogList.find((item) => item.toLowerCase() === clean.toLowerCase());
  return match ?? null;
}

export function inferCategoryFromTitle(
  title: string,
  type: TransactionType,
  catalog: CategoryCatalog,
): string {
  const lower = title.toLowerCase();
  const list = catalog[type];
  const pickIfPresent = (candidate: string): string | null =>
    list.find((c) => c.toLowerCase() === candidate.toLowerCase()) ?? null;

  if (type === 'inflow') {
    if (/(payroll|salary|paycheck|wages|stipend)/.test(lower)) {
      return pickIfPresent('Salary') ?? list[0] ?? 'Other';
    }
    if (/(freelance|client|invoice|contract|consulting)/.test(lower)) {
      return pickIfPresent('Freelance') ?? list[0] ?? 'Other';
    }
    if (/(dividend|interest|stock|etf|yield|invest)/.test(lower)) {
      return pickIfPresent('Investments') ?? list[0] ?? 'Other';
    }
    return pickIfPresent('Other') ?? list[0] ?? 'Other';
  }

  if (type === 'savings') {
    if (/(emergency|rainy)/.test(lower)) {
      return pickIfPresent('Emergency Fund') ?? list[0] ?? 'Savings Transfer';
    }
    if (/(invest|index|etf|brokerage|ira|401k)/.test(lower)) {
      return pickIfPresent('Investments') ?? list[0] ?? 'Savings Transfer';
    }
    return pickIfPresent('Savings Transfer') ?? list[0] ?? 'Other';
  }

  // Outflow keyword hints
  const hints: [RegExp, string][] = [
    [/(rent|mortgage|lease|apartment|hoa|landlord)/, 'Housing'],
    [/(grocery|groceries|market|supermarket|trader joe|whole foods|aldi|costco|walmart)/, 'Groceries'],
    [/(coffee|cafe|starbucks|restaurant|dining|lunch|dinner|bistro|bakery|pizza|burger|doordash|ubereats)/, 'Dining'],
    [/(uber|lyft|fuel|gas|shell|chevron|transit|metro|subway|parking|toll|flight|train)/, 'Transport'],
    [/(electric|water|internet|fiber|wifi|utility|utilities|power|phone|mobile|verizon|comcast)/, 'Utilities'],
    [/(pharmacy|dental|doctor|clinic|hospital|medical|gym|fitness|health|cvs|walgreens)/, 'Health'],
    [/(netflix|spotify|hulu|cinema|movie|concert|game|steam|streaming|book)/, 'Entertainment'],
    [/(amazon|target|shoes|clothing|apparel|shop|store|mall|electronics)/, 'Shopping'],
  ];

  for (const [pattern, target] of hints) {
    if (pattern.test(lower)) {
      const found = pickIfPresent(target);
      if (found) return found;
    }
  }

  return pickIfPresent('Other') ?? list[0] ?? 'Other';
}

function buildDuplicateKey(date: string, amount: number, title: string): string {
  return `${date}|${roundMoney(amount).toFixed(2)}|${title.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

export function buildImportPreviewRows(
  sheet: ParsedSheet,
  mapping: ColumnMapping,
  existingTransactions: readonly Transaction[],
  catalog: CategoryCatalog,
  fallbackDate: string,
): ImportPreviewResult {
  const existingKeys = new Set(
    existingTransactions.map((tx) => buildDuplicateKey(tx.date, tx.amount, tx.title)),
  );

  const rows: ImportPreviewRow[] = [];
  let skippedSummaryCount = 0;
  let skippedBlankCount = 0;
  let truncatedCount = 0;

  const newCategoryMaps: Record<TransactionType, Map<string, string>> = {
    outflow: new Map(),
    inflow: new Map(),
    savings: new Map(),
  };

  for (let i = 0; i < sheet.dataRows.length; i++) {
    const rawRow = sheet.dataRows[i];
    if (isRowEmpty(rawRow)) {
      skippedBlankCount++;
      continue;
    }

    const rawTitle = mapping.titleCol !== null ? cellToString(rawRow[mapping.titleCol]) : '';
    const firstNonEmpty = cellToString(rawRow.find((c) => cellToString(c) !== ''));

    if (
      (rawTitle && SUMMARY_ROW_REGEX.test(rawTitle)) ||
      (!rawTitle && firstNonEmpty && SUMMARY_ROW_REGEX.test(firstNonEmpty))
    ) {
      skippedSummaryCount++;
      continue;
    }

    // Parse amount + infer type
    let amount = 0;
    let type: TransactionType = 'outflow';
    const explicitType =
      mapping.typeCol !== null ? normalizeImportedType(rawRow[mapping.typeCol]) : null;

    if (mapping.amountMode === 'split') {
      const inflowAmt =
        mapping.inflowCol !== null ? parseFlexibleAmount(rawRow[mapping.inflowCol]) : null;
      const outflowAmt =
        mapping.outflowCol !== null ? parseFlexibleAmount(rawRow[mapping.outflowCol]) : null;

      if (inflowAmt !== null && Math.abs(inflowAmt) > 0 && (outflowAmt === null || outflowAmt === 0)) {
        amount = roundMoney(Math.abs(inflowAmt));
        type = explicitType ?? 'inflow';
      } else if (outflowAmt !== null && Math.abs(outflowAmt) > 0) {
        amount = roundMoney(Math.abs(outflowAmt));
        type = explicitType ?? 'outflow';
      } else if (inflowAmt !== null && Math.abs(inflowAmt) > 0) {
        amount = roundMoney(Math.abs(inflowAmt));
        type = explicitType ?? 'inflow';
      }
    } else {
      const rawAmt =
        mapping.amountCol !== null ? parseFlexibleAmount(rawRow[mapping.amountCol]) : null;
      if (rawAmt !== null && rawAmt !== 0) {
        amount = roundMoney(Math.abs(rawAmt));
        if (explicitType) {
          type = explicitType;
        } else if (mapping.signConvention === 'negative_is_expense') {
          type = rawAmt < 0 ? 'outflow' : 'inflow';
        } else {
          type = rawAmt < 0 ? 'inflow' : 'outflow';
        }
      } else if (explicitType) {
        type = explicitType;
      }
    }

    // Parse date
    const parsedDate =
      mapping.dateCol !== null ? parseFlexibleDate(rawRow[mapping.dateCol]) : null;
    const date = parsedDate ?? '';

    // Skip footer/note rows that have neither a valid date nor a nonzero amount
    if (!parsedDate && amount === 0) {
      skippedSummaryCount++;
      continue;
    }

    if (rows.length >= MAX_IMPORT_ROWS) {
      truncatedCount++;
      continue;
    }

    const title = (rawTitle || 'Imported entry').slice(0, MAX_TITLE_LENGTH);
    const rawNote = mapping.noteCol !== null ? cellToString(rawRow[mapping.noteCol]) : '';
    const note = rawNote ? rawNote.slice(0, MAX_NOTE_LENGTH) : undefined;
    const rawPaymentMethod =
      mapping.paymentMethodCol !== null
        ? normalizePaymentMethodName(cellToString(rawRow[mapping.paymentMethodCol])).slice(
            0,
            MAX_PAYMENT_METHOD_LENGTH,
          )
        : '';
    const paymentMethod = rawPaymentMethod || undefined;

    // Resolve category
    const rawCategory =
      mapping.categoryCol !== null ? normalizeCategoryName(cellToString(rawRow[mapping.categoryCol])) : '';
    let category: string;
    let isNewCategory = false;

    if (rawCategory) {
      const matched = findMatchingCatalogCategory(rawCategory, catalog[type]);
      if (matched) {
        category = matched;
      } else {
        category = rawCategory.slice(0, MAX_CATEGORY_LENGTH);
        isNewCategory = true;
        const lowerKey = category.toLowerCase();
        if (!newCategoryMaps[type].has(lowerKey)) {
          newCategoryMaps[type].set(lowerKey, category);
        }
      }
    } else {
      category = inferCategoryFromTitle(title, type, catalog);
    }

    const issues: string[] = [];
    const finalDate = date || fallbackDate;
    if (!parsedDate) {
      issues.push('Missing or unrecognized date');
    } else if (!DATE_REGEX.test(finalDate)) {
      issues.push('Invalid date format');
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      issues.push('Amount must be greater than zero');
    } else if (amount > MAX_AMOUNT) {
      issues.push('Amount exceeds maximum limit');
    }
    if (!rawTitle) {
      issues.push('Missing description (using fallback)');
    }

    const hasBlockingIssue = !parsedDate || amount <= 0 || amount > MAX_AMOUNT;
    const isDuplicate =
      !hasBlockingIssue && existingKeys.has(buildDuplicateKey(finalDate, amount, title));

    rows.push({
      rowId: `imp_${i}_${sheet.headerRowIndex + i + 2}`,
      sourceRowNumber: sheet.headerRowIndex + i + 2,
      selected: !hasBlockingIssue && !isDuplicate,
      type,
      title,
      amount,
      category,
      ...(paymentMethod ? { paymentMethod } : {}),
      date: finalDate,
      ...(note ? { note } : {}),
      isDuplicate,
      isNewCategory,
      issues,
    });
  }

  const duplicateCount = rows.filter((r) => r.isDuplicate).length;
  const invalidCount = rows.filter((r) => r.issues.some((iss) => !iss.includes('fallback'))).length;

  return {
    rows,
    skippedSummaryCount,
    skippedBlankCount,
    duplicateCount,
    invalidCount,
    truncatedCount,
    newCategoriesByType: {
      outflow: Array.from(newCategoryMaps.outflow.values()),
      inflow: Array.from(newCategoryMaps.inflow.values()),
      savings: Array.from(newCategoryMaps.savings.values()),
    },
  };
}

export function downloadSampleImportWorkbook(): void {
  const sampleRows = [
    ['Date', 'Description', 'Type', 'Category', 'Payment Method', 'Amount', 'Note'],
    ['2026-12-01', 'Monthly Salary Deposit', 'Income', 'Salary', '', 3200.0, 'Direct deposit'],
    ['2026-12-03', 'Greenleaf Grocery Store', 'Expense', 'Groceries', 'Credit Card', 124.85, 'Weekly groceries'],
    ['2026-12-05', 'City Electric Utility', 'Expense', 'Utilities', 'Bank Transfer', 92.4, 'Monthly power bill'],
    ['2026-12-08', 'Emergency Reserve Transfer', 'Savings', 'Emergency Fund', '', 400.0, 'Auto transfer'],
    ['2026-12-10', 'Neighborhood Vet Clinic', 'Expense', 'Pet Care', 'Debit Card', 78.0, 'Custom category example'],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Financial Report');
  XLSX.writeFile(wb, 'ClearFlow-Import-Template.xlsx');
}
