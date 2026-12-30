import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { DEFAULT_CATEGORY_CATALOG } from '../types/finance';
import {
  autoDetectColumnMapping,
  buildImportPreviewRows,
  parseFlexibleAmount,
  parseFlexibleDate,
  parseWorkbookBuffer,
} from './spreadsheetImport';

function buildXlsxBuffer(sheets: Record<string, unknown[][]>): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return out;
}

test('parseFlexibleDate parses ISO, US/EU slashes, month names, and Excel serial numbers cleanly', () => {
  assert.equal(parseFlexibleDate('2026-12-15'), '2026-12-15');
  assert.equal(parseFlexibleDate('12/05/2026'), '2026-12-05');
  assert.equal(parseFlexibleDate('25/12/2026'), '2026-12-25');
  assert.equal(parseFlexibleDate('Dec 18, 2026'), '2026-12-18');
  assert.equal(parseFlexibleDate('18-Dec-2026'), '2026-12-18');
  // Excel serial date 46371 = 2026-12-15
  assert.equal(parseFlexibleDate(46371), '2026-12-15');
  assert.equal(parseFlexibleDate('not a date'), null);
});

test('parseFlexibleAmount strips currency symbols, commas, accounting parentheses, and unicode minus', () => {
  assert.equal(parseFlexibleAmount('$1,250.50'), 1250.5);
  assert.equal(parseFlexibleAmount('($42.75)'), -42.75);
  assert.equal(parseFlexibleAmount('−₱310.00'), -310);
  assert.equal(parseFlexibleAmount('98.20-'), -98.2);
  assert.equal(parseFlexibleAmount('N/A'), null);
});

test('auto-detects header row below report banners and supports split Debit/Credit bank statements', () => {
  const buf = buildXlsxBuffer({
    'Bank Export': [
      ['ClearBank Monthly Statement — December 2026'],
      ['Account: Checking ****1029'],
      ['Posted Date', 'Merchant Details', 'Debit', 'Credit', 'Remarks'],
      ['12/01/2026', 'Acme Payroll Direct Deposit', '', '$3,100.00', 'Biweekly pay'],
      ['12/03/2026', 'Whole Foods Market', '$142.30', '', 'Weekly food'],
      ['12/04/2026', 'City Fiber Internet', '$79.00', '', ''],
      ['', 'Total', '$221.30', '$3,100.00', ''],
    ],
  });

  const parsed = parseWorkbookBuffer(buf, 'bank-export.xlsx');
  assert.equal(parsed.sheets.length, 1);
  const sheet = parsed.sheets[0];
  assert.equal(sheet.headerRowIndex, 2);

  const mapping = autoDetectColumnMapping(sheet.headers, sheet.dataRows);
  assert.equal(mapping.amountMode, 'split');
  assert.equal(mapping.dateCol, 0);
  assert.equal(mapping.titleCol, 1);
  assert.equal(mapping.outflowCol, 2);
  assert.equal(mapping.inflowCol, 3);
  assert.equal(mapping.noteCol, 4);

  const preview = buildImportPreviewRows(sheet, mapping, [], DEFAULT_CATEGORY_CATALOG, '2026-12-23');
  assert.equal(preview.rows.length, 3);
  assert.equal(preview.skippedSummaryCount, 1);

  assert.equal(preview.rows[0].type, 'inflow');
  assert.equal(preview.rows[0].amount, 3100);
  assert.equal(preview.rows[0].category, 'Salary');

  assert.equal(preview.rows[1].type, 'outflow');
  assert.equal(preview.rows[1].amount, 142.3);
  assert.equal(preview.rows[1].category, 'Groceries');

  assert.equal(preview.rows[2].category, 'Utilities');
});

test('detects signed single-column amounts, custom categories, and existing duplicates', () => {
  const buf = buildXlsxBuffer({
    'Personal Sheet': [
      ['Date', 'Item', 'Amount', 'Category'],
      ['2026-12-10', 'Neighborhood Vet Clinic', '-88.50', 'Pet Care'],
      ['2026-12-12', 'Consulting Invoice', '+650.00', 'Freelance'],
      ['2026-12-15', 'Duplicate Coffee', '-6.50', 'Dining'],
    ],
  });

  const parsed = parseWorkbookBuffer(buf, 'personal.xlsx');
  const sheet = parsed.sheets[0];
  const mapping = autoDetectColumnMapping(sheet.headers, sheet.dataRows);
  assert.equal(mapping.amountMode, 'single');
  assert.equal(mapping.signConvention, 'negative_is_expense');

  const existing = [
    {
      id: 'tx_existing',
      userId: 'local-user',
      type: 'outflow' as const,
      title: 'Duplicate Coffee',
      amount: 6.5,
      category: 'Dining',
      date: '2026-12-15',
      monthKey: '2026-12',
    },
  ];

  const preview = buildImportPreviewRows(sheet, mapping, existing, DEFAULT_CATEGORY_CATALOG, '2026-12-23');
  assert.equal(preview.rows.length, 3);
  assert.equal(preview.duplicateCount, 1);

  // First row: custom category "Pet Care" flagged as new
  assert.equal(preview.rows[0].type, 'outflow');
  assert.equal(preview.rows[0].amount, 88.5);
  assert.equal(preview.rows[0].category, 'Pet Care');
  assert.equal(preview.rows[0].isNewCategory, true);
  assert.equal(preview.rows[0].selected, true);
  assert.deepEqual(preview.newCategoriesByType.outflow, ['Pet Care']);

  // Second row: positive signed amount => inflow
  assert.equal(preview.rows[1].type, 'inflow');
  assert.equal(preview.rows[1].amount, 650);
  assert.equal(preview.rows[1].isNewCategory, false);

  // Third row: flagged as duplicate and unchecked by default
  assert.equal(preview.rows[2].isDuplicate, true);
  assert.equal(preview.rows[2].selected, false);
});

test('auto-detects Mode of Payment column and populates paymentMethod on imported rows', () => {
  const buf = buildXlsxBuffer({
    Expenses: [
      ['Date', 'Description', 'Category', 'Mode of Payment', 'Amount'],
      ['2026-12-18', 'Corner Bakery', 'Dining', 'GCash', '15.40'],
      ['2026-12-19', 'City Train Pass', 'Transport', 'Credit Card', '45.00'],
    ],
  });

  const parsed = parseWorkbookBuffer(buf, 'expenses-mop.xlsx');
  const sheet = parsed.sheets[0];
  const mapping = autoDetectColumnMapping(sheet.headers, sheet.dataRows);
  assert.equal(mapping.paymentMethodCol, 3);

  const preview = buildImportPreviewRows(sheet, mapping, [], DEFAULT_CATEGORY_CATALOG, '2026-12-23');
  assert.equal(preview.rows.length, 2);
  assert.equal(preview.rows[0].paymentMethod, 'GCash');
  assert.equal(preview.rows[1].paymentMethod, 'Credit Card');
});
