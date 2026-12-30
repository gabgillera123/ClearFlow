import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  CategoryCatalog,
  CurrencyCode,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  DATE_REGEX,
  formatCurrency,
  MAX_CATEGORY_LENGTH,
  MAX_TITLE_LENGTH,
  roundMoney,
  TransactionInput,
} from '../utils/finance';
import { getTodayDateString } from '../utils/seedData';
import {
  autoDetectColumnMapping,
  buildImportPreviewRows,
  ColumnMapping,
  downloadSampleImportWorkbook,
  extractSheetAtHeader,
  ImportPreviewRow,
  MAX_IMPORT_ROWS,
  ParsedSheet,
  ParsedWorkbook,
  parseWorkbookBuffer,
} from '../utils/spreadsheetImport';

interface ImportSheetModalProps {
  isOpen: boolean;
  currency: CurrencyCode;
  existingTransactions: readonly Transaction[];
  categoryCatalog: CategoryCatalog;
  paymentMethods: readonly string[];
  onClose: () => void;
  onImport: (payload: {
    rows: TransactionInput[];
    addNewCategories: boolean;
  }) => Promise<{
    ok: boolean;
    importedCount: number;
    newCategoriesAdded: number;
    latestMonthKey?: string;
    error?: string;
  }>;
  onJumpToMonth?: (monthKey: string) => void;
}

type Step = 'upload' | 'map' | 'review' | 'done';

const NONE_COL = -1;

export function ImportSheetModal({
  isOpen,
  currency,
  existingTransactions,
  categoryCatalog,
  paymentMethods,
  onClose,
  onImport,
  onJumpToMonth,
}: ImportSheetModalProps) {
  const [step, setStep] = useState<Step>('upload');
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [metaStats, setMetaStats] = useState({
    skippedSummaryCount: 0,
    duplicateCount: 0,
    truncatedCount: 0,
  });
  const [newCategoriesByType, setNewCategoriesByType] = useState<
    Record<TransactionType, string[]>
  >({ outflow: [], inflow: [], savings: [] });
  const [addNewCategories, setAddNewCategories] = useState(true);
  const [parseError, setParseError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    newCategoriesAdded: number;
    latestMonthKey?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset modal state whenever opened fresh
  useEffect(() => {
    if (!isOpen) return;
    setStep('upload');
    setWorkbook(null);
    setSelectedSheetIdx(0);
    setHeaderRowIndex(0);
    setMapping(null);
    setPreviewRows([]);
    setMetaStats({ skippedSummaryCount: 0, duplicateCount: 0, truncatedCount: 0 });
    setNewCategoriesByType({ outflow: [], inflow: [], savings: [] });
    setAddNewCategories(true);
    setParseError(null);
    setImporting(false);
    setImportResult(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, importing, onClose]);

  const activeSheet: ParsedSheet | null = useMemo(() => {
    if (!workbook || !workbook.sheets[selectedSheetIdx]) return null;
    const base = workbook.sheets[selectedSheetIdx];
    if (base.headerRowIndex === headerRowIndex) return base;
    return extractSheetAtHeader(base.name, base.rawRows, headerRowIndex);
  }, [workbook, selectedSheetIdx, headerRowIndex]);

  const selectedValidRows = useMemo(
    () =>
      previewRows.filter(
        (r) => r.selected && DATE_REGEX.test(r.date) && Number.isFinite(r.amount) && r.amount > 0,
      ),
    [previewRows],
  );

  const reviewTotals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    let savings = 0;
    for (const r of selectedValidRows) {
      if (r.type === 'inflow') inflow += r.amount;
      else if (r.type === 'outflow') outflow += r.amount;
      else savings += r.amount;
    }
    return {
      inflow: roundMoney(inflow),
      outflow: roundMoney(outflow),
      savings: roundMoney(savings),
    };
  }, [selectedValidRows]);

  const allNewCategoryNames = useMemo(
    () => [
      ...newCategoriesByType.outflow,
      ...newCategoriesByType.inflow,
      ...newCategoriesByType.savings,
    ],
    [newCategoriesByType],
  );

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setParseError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['xlsx', 'xls', 'csv', 'ods'].includes(ext)) {
      setParseError('Please upload an Excel (.xlsx, .xls) or CSV (.csv) spreadsheet file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setParseError('Spreadsheet file is too large (10 MB maximum).');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(buffer, file.name);
      if (parsed.sheets.length === 0) {
        setParseError('This file does not contain any readable rows.');
        return;
      }
      const first = parsed.sheets[0];
      setWorkbook(parsed);
      setSelectedSheetIdx(0);
      setHeaderRowIndex(first.headerRowIndex);
      setMapping(autoDetectColumnMapping(first.headers, first.dataRows));
      setStep('map');
    } catch {
      setParseError('Could not read that spreadsheet. Try saving it as .xlsx or .csv and upload again.');
    }
  };

  const handleSelectSheet = (idx: number) => {
    if (!workbook || !workbook.sheets[idx]) return;
    const target = workbook.sheets[idx];
    setSelectedSheetIdx(idx);
    setHeaderRowIndex(target.headerRowIndex);
    setMapping(autoDetectColumnMapping(target.headers, target.dataRows));
  };

  const handleHeaderRowChange = (nextIdx: number) => {
    if (!workbook || !workbook.sheets[selectedSheetIdx]) return;
    const base = workbook.sheets[selectedSheetIdx];
    const updated = extractSheetAtHeader(base.name, base.rawRows, nextIdx);
    setHeaderRowIndex(nextIdx);
    setMapping(autoDetectColumnMapping(updated.headers, updated.dataRows));
  };

  const canProceedToReview = Boolean(
    activeSheet &&
      mapping &&
      mapping.dateCol !== null &&
      ((mapping.amountMode === 'single' && mapping.amountCol !== null) ||
        (mapping.amountMode === 'split' &&
          (mapping.inflowCol !== null || mapping.outflowCol !== null))),
  );

  const handleGoToReview = () => {
    if (!activeSheet || !mapping) return;
    const result = buildImportPreviewRows(
      activeSheet,
      mapping,
      existingTransactions,
      categoryCatalog,
      getTodayDateString(),
    );
    setPreviewRows(result.rows);
    setMetaStats({
      skippedSummaryCount: result.skippedSummaryCount,
      duplicateCount: result.duplicateCount,
      truncatedCount: result.truncatedCount,
    });
    setNewCategoriesByType(result.newCategoriesByType);
    setStep('review');
  };

  const updateRow = (rowId: string, patch: Partial<ImportPreviewRow>) => {
    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const next = { ...row, ...patch };
        const issues: string[] = [];
        if (!DATE_REGEX.test(next.date)) issues.push('Invalid date');
        if (!Number.isFinite(next.amount) || next.amount <= 0) issues.push('Amount must be > 0');
        return { ...next, issues };
      }),
    );
  };

  const handleSelectAllValid = (checked: boolean) => {
    setPreviewRows((prev) =>
      prev.map((row) => {
        const valid = DATE_REGEX.test(row.date) && Number.isFinite(row.amount) && row.amount > 0;
        if (!valid) return { ...row, selected: false };
        return { ...row, selected: checked && !row.isDuplicate };
      }),
    );
  };

  const handleConfirmImport = async () => {
    if (selectedValidRows.length === 0 || importing) return;
    setImporting(true);
    setParseError(null);
    try {
      const inputs: TransactionInput[] = selectedValidRows.map((row) => ({
        type: row.type,
        title: row.title.trim() || 'Imported entry',
        amount: row.amount,
        category: row.category.trim() || categoryCatalog[row.type][0] || 'Other',
        ...(row.paymentMethod?.trim() ? { paymentMethod: row.paymentMethod.trim() } : {}),
        date: row.date,
        ...(row.note ? { note: row.note } : {}),
      }));
      const res = await onImport({
        rows: inputs,
        addNewCategories,
      });
      if (!res.ok) {
        setParseError(res.error ?? 'Could not import transactions. Please try again.');
        return;
      }
      setImportResult({
        importedCount: res.importedCount,
        newCategoriesAdded: res.newCategoriesAdded,
        latestMonthKey: res.latestMonthKey,
      });
      setStep('done');
    } finally {
      setImporting(false);
    }
  };

  const colVal = (v: number | null) => (v === null ? NONE_COL : v);
  const parseColVal = (raw: string) => {
    const n = Number(raw);
    return n < 0 ? null : n;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B253A]/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        className="w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE8F0] shadow-xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="sm:hidden w-10 h-1.5 bg-[#CBDCE8] rounded-full mx-auto mt-3 shrink-0" aria-hidden="true" />
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-[#E6EFF5] shrink-0">
          <div className="min-w-0">
            <h2 id="import-modal-title" className="text-lg font-bold text-[#0B253A]">
              Import Excel or CSV Report
            </h2>
            <p className="text-xs text-[#5C768C] mt-0.5">
              {step === 'upload' && 'Upload any bank statement, Excel workbook, or Google Sheets export.'}
              {step === 'map' && `Match columns from "${workbook?.fileName ?? ''}" to ClearFlow fields.`}
              {step === 'review' && 'Check parsed rows, adjust categories or dates, and skip duplicates.'}
              {step === 'done' && 'Your financial report has been imported into ClearFlow.'}
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Close import dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#3B556B] hover:bg-[#EEF5FA] transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Step Indicator */}
        {step !== 'done' && (
          <div className="px-5 sm:px-6 py-2.5 bg-[#F6F9FC] border-b border-[#EEF5FA] flex items-center gap-4 text-xs font-semibold shrink-0 overflow-x-auto">
            {[
              { id: 'upload', label: '1. Upload File' },
              { id: 'map', label: '2. Map Columns' },
              { id: 'review', label: '3. Review & Import' },
            ].map((item) => {
              const active = step === item.id;
              return (
                <span
                  key={item.id}
                  className={`whitespace-nowrap ${
                    active ? 'text-[#0F5CA8]' : 'text-[#7D95A8]'
                  }`}
                >
                  {item.label}
                </span>
              );
            })}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {parseError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          )}

          {/* STEP 1: UPLOAD */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleFile(dropped);
                }}
                className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                  dragging
                    ? 'border-[#0F5CA8] bg-[#E9F3FC]/60'
                    : 'border-[#CBDCE8] bg-[#FAFBFD] hover:border-[#74A9D6]'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-[#E9F3FC] text-[#0F5CA8] flex items-center justify-center mx-auto mb-3">
                  <FileSpreadsheet className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold text-[#0B253A]">
                  Drop your Excel or CSV file here
                </p>
                <p className="text-xs text-[#5C768C] mt-1 max-w-md mx-auto">
                  Supports <span className="font-semibold">.xlsx</span>,{' '}
                  <span className="font-semibold">.xls</span>, and{' '}
                  <span className="font-semibold">.csv</span> files—even if column names or date formats differ from ClearFlow.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.ods"
                  aria-label="Choose spreadsheet file"
                  className="sr-only"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) void handleFile(picked);
                    e.target.value = '';
                  }}
                />
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    Choose Spreadsheet
                  </button>
                  <button
                    type="button"
                    onClick={downloadSampleImportWorkbook}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm font-semibold text-[#0B253A] hover:bg-[#EEF5FA] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-[#A63D68]" aria-hidden="true" />
                    Download Sample Sheet
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#3B556B]">
                <div className="p-3.5 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="font-semibold text-[#0B253A]">Flexible columns</p>
                  <p className="mt-0.5 text-[#5C768C]">
                    Works with single signed amounts or separate Debit / Credit columns.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="font-semibold text-[#0B253A]">Custom categories</p>
                  <p className="mt-0.5 text-[#5C768C]">
                    Matches existing categories or lets you add new ones automatically.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="font-semibold text-[#0B253A]">Duplicate guard</p>
                  <p className="mt-0.5 text-[#5C768C]">
                    Skips total rows and flags entries already in your ledger.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: MAP COLUMNS */}
          {step === 'map' && workbook && activeSheet && mapping && (
            <div className="space-y-5">
              {/* Sheet Picker & Header Row Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="import-sheet-select" className="block text-xs font-semibold text-[#3B556B] mb-1">
                    Worksheet tab
                  </label>
                  <select
                    id="import-sheet-select"
                    value={selectedSheetIdx}
                    onChange={(e) => handleSelectSheet(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    {workbook.sheets.map((s, idx) => (
                      <option key={s.name} value={idx}>
                        {s.name} ({s.dataRows.length} rows)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="import-header-row" className="block text-xs font-semibold text-[#3B556B] mb-1">
                    Header row number
                  </label>
                  <select
                    id="import-header-row"
                    value={headerRowIndex}
                    onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    {workbook.sheets[selectedSheetIdx].rawRows.slice(0, 12).map((row, idx) => {
                      const snippet = row
                        .map((c) => String(c ?? '').trim())
                        .filter(Boolean)
                        .slice(0, 3)
                        .join(' · ')
                        .slice(0, 42);
                      return (
                        <option key={idx} value={idx}>
                          Row {idx + 1}
                          {snippet ? `: ${snippet}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Amount Mode Switcher */}
              <div className="p-3.5 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0B253A]">How are amounts formatted?</span>
                  <div className="inline-flex p-1 rounded-xl bg-white border border-[#DDE8F0]">
                    <button
                      type="button"
                      onClick={() =>
                        setMapping((prev) => (prev ? { ...prev, amountMode: 'single' } : prev))
                      }
                      aria-pressed={mapping.amountMode === 'single'}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        mapping.amountMode === 'single'
                          ? 'bg-[#0F5CA8] text-white'
                          : 'text-[#3B556B]'
                      }`}
                    >
                      Single Amount
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMapping((prev) => (prev ? { ...prev, amountMode: 'split' } : prev))
                      }
                      aria-pressed={mapping.amountMode === 'split'}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        mapping.amountMode === 'split'
                          ? 'bg-[#0F5CA8] text-white'
                          : 'text-[#3B556B]'
                      }`}
                    >
                      Split Inflow / Outflow
                    </button>
                  </div>
                </div>

                {mapping.amountMode === 'single' && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-[#3B556B]">
                    <label htmlFor="import-sign-convention" className="font-medium shrink-0">
                      When Type column is blank:
                    </label>
                    <select
                      id="import-sign-convention"
                      value={mapping.signConvention}
                      onChange={(e) =>
                        setMapping((prev) =>
                          prev
                            ? {
                                ...prev,
                                signConvention: e.target.value as ColumnMapping['signConvention'],
                              }
                            : prev,
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#CBDCE8] bg-white text-xs font-medium text-[#0B253A]"
                    >
                      <option value="negative_is_expense">
                        Negative (-) = Expense, Positive (+) = Income
                      </option>
                      <option value="positive_is_expense">
                        Positive (+) = Expense, Negative (-) = Income
                      </option>
                    </select>
                  </div>
                )}
              </div>

              {/* Column Mapping Dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="map-date" className="block text-xs font-semibold text-[#0B253A] mb-1">
                    Date column <span className="text-[#C81E1E]">*</span>
                  </label>
                  <select
                    id="map-date"
                    value={colVal(mapping.dateCol)}
                    onChange={(e) =>
                      setMapping((prev) => (prev ? { ...prev, dateCol: parseColVal(e.target.value) } : prev))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    <option value={NONE_COL}>— Select column —</option>
                    {activeSheet.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-title" className="block text-xs font-semibold text-[#0B253A] mb-1">
                    Description / Merchant
                  </label>
                  <select
                    id="map-title"
                    value={colVal(mapping.titleCol)}
                    onChange={(e) =>
                      setMapping((prev) => (prev ? { ...prev, titleCol: parseColVal(e.target.value) } : prev))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    <option value={NONE_COL}>— None (use fallback) —</option>
                    {activeSheet.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                {mapping.amountMode === 'single' ? (
                  <div>
                    <label htmlFor="map-amount" className="block text-xs font-semibold text-[#0B253A] mb-1">
                      Amount column <span className="text-[#C81E1E]">*</span>
                    </label>
                    <select
                      id="map-amount"
                      value={colVal(mapping.amountCol)}
                      onChange={(e) =>
                        setMapping((prev) =>
                          prev ? { ...prev, amountCol: parseColVal(e.target.value) } : prev,
                        )
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                    >
                      <option value={NONE_COL}>— Select column —</option>
                      {activeSheet.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <div>
                      <label htmlFor="map-outflow" className="block text-xs font-semibold text-[#0B253A] mb-1">
                        Expense / Debit column
                      </label>
                      <select
                        id="map-outflow"
                        value={colVal(mapping.outflowCol)}
                        onChange={(e) =>
                          setMapping((prev) =>
                            prev ? { ...prev, outflowCol: parseColVal(e.target.value) } : prev,
                          )
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                      >
                        <option value={NONE_COL}>— Ignore —</option>
                        {activeSheet.headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="map-inflow" className="block text-xs font-semibold text-[#0B253A] mb-1">
                        Income / Credit column
                      </label>
                      <select
                        id="map-inflow"
                        value={colVal(mapping.inflowCol)}
                        onChange={(e) =>
                          setMapping((prev) =>
                            prev ? { ...prev, inflowCol: parseColVal(e.target.value) } : prev,
                          )
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                      >
                        <option value={NONE_COL}>— Ignore —</option>
                        {activeSheet.headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="map-type" className="block text-xs font-semibold text-[#0B253A] mb-1">
                    Cashflow Type (optional)
                  </label>
                  <select
                    id="map-type"
                    value={colVal(mapping.typeCol)}
                    onChange={(e) =>
                      setMapping((prev) => (prev ? { ...prev, typeCol: parseColVal(e.target.value) } : prev))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    <option value={NONE_COL}>— Auto-detect from amounts —</option>
                    {activeSheet.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-category" className="block text-xs font-semibold text-[#0B253A] mb-1">
                    Category (optional)
                  </label>
                  <select
                    id="map-category"
                    value={colVal(mapping.categoryCol)}
                    onChange={(e) =>
                      setMapping((prev) =>
                        prev ? { ...prev, categoryCol: parseColVal(e.target.value) } : prev,
                      )
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    <option value={NONE_COL}>— Auto-suggest from description —</option>
                    {activeSheet.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-payment-method" className="block text-xs font-semibold text-[#0B253A] mb-1">
                    Payment Method (optional)
                  </label>
                  <select
                    id="map-payment-method"
                    value={colVal(mapping.paymentMethodCol)}
                    onChange={(e) =>
                      setMapping((prev) =>
                        prev ? { ...prev, paymentMethodCol: parseColVal(e.target.value) } : prev,
                      )
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    <option value={NONE_COL}>— Ignore —</option>
                    {activeSheet.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="map-note" className="block text-xs font-semibold text-[#0B253A] mb-1">
                    Note / Memo (optional)
                  </label>
                  <select
                    id="map-note"
                    value={colVal(mapping.noteCol)}
                    onChange={(e) =>
                      setMapping((prev) => (prev ? { ...prev, noteCol: parseColVal(e.target.value) } : prev))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A]"
                  >
                    <option value={NONE_COL}>— Ignore —</option>
                    {activeSheet.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Sample Sheet Preview */}
              <div>
                <p className="text-xs font-semibold text-[#3B556B] mb-2">
                  Detected sheet preview (first 3 rows)
                </p>
                <div className="overflow-x-auto rounded-xl border border-[#E6EFF5]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#EEF5FA]/70 border-b border-[#DDE8F0] text-[#3B556B]">
                        {activeSheet.headers.map((h, i) => (
                          <th key={i} className="py-2 px-3 font-semibold whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF5FA]">
                      {activeSheet.dataRows.slice(0, 3).map((row, rIdx) => (
                        <tr key={rIdx}>
                          {activeSheet.headers.map((_, cIdx) => (
                            <td key={cIdx} className="py-2 px-3 text-[#0B253A] whitespace-nowrap max-w-[180px] truncate">
                              {String(row[cIdx] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: REVIEW & IMPORT */}
          {step === 'review' && (
            <div className="space-y-4">
              {/* Summary Totals Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="text-[#5C768C]">Selected rows</p>
                  <p className="text-base font-bold text-[#0B253A] font-mono tabular-nums mt-0.5">
                    {selectedValidRows.length} / {previewRows.length}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="text-[#5C768C]">Inflow</p>
                  <p className="text-base font-bold text-[#0F5CA8] font-mono tabular-nums mt-0.5 truncate">
                    {formatCurrency(reviewTotals.inflow, currency)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="text-[#5C768C]">Outflow</p>
                  <p className="text-base font-bold text-[#0B253A] font-mono tabular-nums mt-0.5 truncate">
                    {formatCurrency(reviewTotals.outflow, currency)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F6F9FC] border border-[#E6EFF5]">
                  <p className="text-[#5C768C]">Savings</p>
                  <p className="text-base font-bold text-[#A63D68] font-mono tabular-nums mt-0.5 truncate">
                    {formatCurrency(reviewTotals.savings, currency)}
                  </p>
                </div>
              </div>

              {/* Cleanup & Duplicate Notices */}
              {(metaStats.duplicateCount > 0 ||
                metaStats.skippedSummaryCount > 0 ||
                metaStats.truncatedCount > 0) && (
                <div className="p-3 rounded-xl bg-[#F6F9FC] border border-[#DDE8F0] text-xs text-[#3B556B] flex flex-wrap items-center gap-x-3 gap-y-1">
                  {metaStats.duplicateCount > 0 && (
                    <span className="font-medium text-[#B45309]">
                      {metaStats.duplicateCount} possible{' '}
                      {metaStats.duplicateCount === 1 ? 'duplicate' : 'duplicates'} unchecked automatically
                    </span>
                  )}
                  {metaStats.skippedSummaryCount > 0 && (
                    <span>
                      {metaStats.skippedSummaryCount} total/summary{' '}
                      {metaStats.skippedSummaryCount === 1 ? 'row' : 'rows'} skipped
                    </span>
                  )}
                  {metaStats.truncatedCount > 0 && (
                    <span className="font-medium text-[#991B1B]">
                      Capped at {MAX_IMPORT_ROWS} rows per import ({metaStats.truncatedCount} extra rows omitted)
                    </span>
                  )}
                </div>
              )}

              {/* New Categories Opt-In */}
              {allNewCategoryNames.length > 0 && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEF6F9] border border-[#F2C7D7] text-xs text-[#0B253A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addNewCategories}
                    onChange={(e) => setAddNewCategories(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#A63D68] rounded"
                  />
                  <span>
                    <span className="font-semibold">
                      Add {allNewCategoryNames.length} new{' '}
                      {allNewCategoryNames.length === 1 ? 'category' : 'categories'} to my dropdowns:
                    </span>{' '}
                    <span className="text-[#5C203B] font-medium">
                      {allNewCategoryNames.slice(0, 8).join(', ')}
                      {allNewCategoryNames.length > 8 ? ` +${allNewCategoryNames.length - 8} more` : ''}
                    </span>
                  </span>
                </label>
              )}

              {/* Quick Bulk Select Bar */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#3B556B]">
                  Review &amp; edit rows before importing
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectAllValid(true)}
                    className="px-2.5 py-1.5 rounded-lg text-[#0F5CA8] font-semibold hover:bg-[#E9F3FC]"
                  >
                    Select non-duplicates
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectAllValid(false)}
                    className="px-2.5 py-1.5 rounded-lg text-[#5C768C] font-semibold hover:bg-[#EEF5FA]"
                  >
                    Unselect all
                  </button>
                </div>
              </div>

              {previewRows.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#5C768C]">
                  No transaction rows were detected with the current column mapping. Go back to adjust your columns or header row.
                </div>
              ) : (
                <ul className="divide-y divide-[#EEF5FA] border border-[#DDE8F0] rounded-2xl overflow-hidden" data-testid="import-preview-list">
                  {previewRows.map((row) => {
                    const hasError = !DATE_REGEX.test(row.date) || row.amount <= 0;
                    const typeCats = categoryCatalog[row.type];
                    const catOptions = typeCats.includes(row.category)
                      ? typeCats
                      : [row.category, ...typeCats];

                    return (
                      <li
                        key={row.rowId}
                        className={`p-3.5 space-y-2.5 ${
                          row.selected ? 'bg-white' : 'bg-[#F8FAFC] opacity-75'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            disabled={hasError}
                            onChange={(e) => updateRow(row.rowId, { selected: e.target.checked })}
                            aria-label={`Include row ${row.sourceRowNumber}: ${row.title}`}
                            className="mt-2.5 w-4 h-4 accent-[#0F5CA8] rounded shrink-0"
                          />
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 min-w-0">
                            <input
                              type="date"
                              value={row.date}
                              aria-label={`Date for row ${row.sourceRowNumber}`}
                              onChange={(e) => updateRow(row.rowId, { date: e.target.value })}
                              className="sm:col-span-3 min-h-[38px] px-2.5 py-1 rounded-lg border border-[#CBDCE8] bg-white text-xs font-mono tabular-nums text-[#0B253A]"
                            />
                            <input
                              type="text"
                              maxLength={MAX_TITLE_LENGTH}
                              value={row.title}
                              aria-label={`Description for row ${row.sourceRowNumber}`}
                              onChange={(e) => updateRow(row.rowId, { title: e.target.value })}
                              className="sm:col-span-4 min-h-[38px] px-2.5 py-1 rounded-lg border border-[#CBDCE8] bg-white text-xs font-medium text-[#0B253A]"
                            />
                            <select
                              value={row.type}
                              aria-label={`Type for row ${row.sourceRowNumber}`}
                              onChange={(e) => {
                                const nextType = e.target.value as TransactionType;
                                updateRow(row.rowId, {
                                  type: nextType,
                                  category: categoryCatalog[nextType][0] ?? 'Other',
                                });
                              }}
                              className="sm:col-span-2 min-h-[38px] px-2 py-1 rounded-lg border border-[#CBDCE8] bg-white text-xs font-semibold text-[#0B253A]"
                            >
                              <option value="outflow">Expense</option>
                              <option value="inflow">Income</option>
                              <option value="savings">Savings</option>
                            </select>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={row.amount || ''}
                              aria-label={`Amount for row ${row.sourceRowNumber}`}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  amount: roundMoney(Number(e.target.value) || 0),
                                })
                              }
                              className="sm:col-span-3 min-h-[38px] px-2.5 py-1 rounded-lg border border-[#CBDCE8] bg-white text-xs font-mono tabular-nums text-right text-[#0B253A]"
                            />
                          </div>
                        </div>

                        <div className="pl-6 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <label htmlFor={`cat-${row.rowId}`} className="text-[#5C768C]">
                              Category:
                            </label>
                            <select
                              id={`cat-${row.rowId}`}
                              value={row.category}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  category: e.target.value.slice(0, MAX_CATEGORY_LENGTH),
                                })
                              }
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#CBDCE8] bg-white text-xs text-[#0B253A]"
                            >
                              {catOptions.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                            {row.isNewCategory && (
                              <span className="text-[11px] font-semibold text-[#A63D68]">
                                New category
                              </span>
                            )}
                            {row.type === 'outflow' && (
                              <>
                                <label htmlFor={`pm-${row.rowId}`} className="text-[#5C768C] ml-1">
                                  Payment:
                                </label>
                                <select
                                  id={`pm-${row.rowId}`}
                                  value={row.paymentMethod ?? ''}
                                  onChange={(e) =>
                                    updateRow(row.rowId, {
                                      paymentMethod: e.target.value || undefined,
                                    })
                                  }
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#CBDCE8] bg-white text-xs text-[#0B253A]"
                                >
                                  <option value="">Not specified</option>
                                  {(row.paymentMethod && !paymentMethods.includes(row.paymentMethod)
                                    ? [row.paymentMethod, ...paymentMethods]
                                    : paymentMethods
                                  ).map((m) => (
                                    <option key={m} value={m}>
                                      {m}
                                    </option>
                                  ))}
                                </select>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            {row.isDuplicate && (
                              <span className="text-[11px] font-semibold text-[#B45309]">
                                Possible duplicate
                              </span>
                            )}
                            {row.issues.length > 0 && (
                              <span className="text-[11px] font-semibold text-[#C81E1E]">
                                {row.issues.join(' · ')}
                              </span>
                            )}
                            <span className="text-[11px] text-[#7D95A8] tabular-nums">
                              Sheet row {row.sourceRowNumber}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* STEP 4: COMPLETE */}
          {step === 'done' && importResult && (
            <div className="py-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#F7D7E3] text-[#5C203B] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#0B253A]">
                  Imported {importResult.importedCount}{' '}
                  {importResult.importedCount === 1 ? 'transaction' : 'transactions'}
                </h3>
                <p className="text-sm text-[#3B556B] mt-1">
                  Your dashboard, spending history, and monthly charts have been updated.
                  {importResult.newCategoriesAdded > 0 &&
                    ` Added ${importResult.newCategoriesAdded} custom ${
                      importResult.newCategoriesAdded === 1 ? 'category' : 'categories'
                    } to your dropdowns.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {importResult.latestMonthKey && onJumpToMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToMonth(importResult.latestMonthKey!);
                      onClose();
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E9F3FC] text-[#0F5CA8] text-sm font-semibold hover:bg-[#D7E9FA] transition-colors"
                  >
                    View Imported Month
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        {step === 'map' && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-[#E6EFF5] bg-white flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setStep('upload')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBDCE8] text-sm font-semibold text-[#3B556B] hover:bg-[#EEF5FA] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Choose Another File
            </button>
            <button
              type="button"
              disabled={!canProceedToReview}
              onClick={handleGoToReview}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Review Transactions</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {step === 'review' && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-[#E6EFF5] bg-white flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              disabled={importing}
              onClick={() => setStep('map')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBDCE8] text-sm font-semibold text-[#3B556B] hover:bg-[#EEF5FA] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Mapping
            </button>
            <button
              type="button"
              disabled={selectedValidRows.length === 0 || importing}
              onClick={() => void handleConfirmImport()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-sm font-semibold hover:bg-[#F0C0D3] disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
            >
              <span>
                {importing
                  ? 'Importing...'
                  : `Import ${selectedValidRows.length} ${
                      selectedValidRows.length === 1 ? 'Transaction' : 'Transactions'
                    }`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
