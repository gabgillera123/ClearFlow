import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  CurrencyCode,
  Transaction,
  TransactionCategory,
  TransactionType,
} from '../types/finance';
import {
  filterTransactions,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  roundMoney,
} from '../utils/finance';

interface HistoryViewProps {
  transactions: readonly Transaction[];
  categories: readonly string[];
  paymentMethods: readonly string[];
  selectedMonth: string;
  currency: CurrencyCode;
  onDeleteTransaction: (tx: Transaction) => Promise<void>;
  onOpenAddModal: (type: TransactionType) => void;
  onOpenImport?: () => void;
}

const TYPE_FILTERS: readonly { id: 'all' | TransactionType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'outflow', label: 'Outflow' },
  { id: 'inflow', label: 'Inflow' },
  { id: 'savings', label: 'Savings' },
];

export function HistoryView({
  transactions,
  categories,
  paymentMethods,
  selectedMonth,
  currency,
  onDeleteTransaction,
  onOpenAddModal,
  onOpenImport,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TransactionCategory>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | string>('all');
  const [scope, setScope] = useState<'month' | 'all'>('month');

  const filtered = useMemo(
    () =>
      filterTransactions(transactions, {
        search,
        type: typeFilter,
        category: categoryFilter,
        paymentMethod: paymentFilter,
        monthKey: scope === 'month' ? selectedMonth : 'all',
      }),
    [transactions, search, typeFilter, categoryFilter, paymentFilter, scope, selectedMonth],
  );

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    let savings = 0;
    for (const tx of filtered) {
      if (tx.type === 'inflow') inflow += tx.amount;
      else if (tx.type === 'outflow') outflow += tx.amount;
      else savings += tx.amount;
    }
    return {
      inflow: roundMoney(inflow),
      outflow: roundMoney(outflow),
      savings: roundMoney(savings),
    };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Filter & Search Bar */}
      <section
        aria-label="Filter spending history"
        className="bg-white border border-[#DDE8F0] rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#5C768C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, category, payment mode, or note..."
              aria-label="Search transactions"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] placeholder:text-[#7D95A8] focus:border-[#0F5CA8]"
            />
          </div>

          {/* Category + Payment Method Dropdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-2.5 shrink-0">
            <div className="lg:w-44">
              <label htmlFor="history-category-filter" className="sr-only">
                Filter by category
              </label>
              <select
                id="history-category-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | TransactionCategory)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] focus:border-[#0F5CA8]"
              >
                <option value="all">All categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:w-44">
              <label htmlFor="history-payment-filter" className="sr-only">
                Filter by payment method
              </label>
              <select
                id="history-payment-filter"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] focus:border-[#0F5CA8]"
              >
                <option value="all">All payment modes</option>
                {paymentMethods.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Month vs All Scope Toggle + Import Sheet */}
          <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
            <div className="flex items-center p-1 bg-[#EEF5FA] rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setScope('month')}
                aria-pressed={scope === 'month'}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  scope === 'month' ? 'bg-white text-[#0B253A] shadow-sm' : 'text-[#3B556B]'
                }`}
              >
                {formatMonthLabel(selectedMonth, 'short')}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                aria-pressed={scope === 'all'}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  scope === 'all' ? 'bg-white text-[#0B253A] shadow-sm' : 'text-[#3B556B]'
                }`}
              >
                All Months
              </button>
            </div>
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBDCE8] bg-white text-[#0B253A] text-xs font-semibold hover:bg-[#EEF5FA] hover:border-[#0F5CA8] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-[#0F5CA8]" aria-hidden="true" />
                <span>Import Sheet</span>
              </button>
            )}
          </div>
        </div>

        {/* Type Filter Tabs + Summary Totals */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[#EEF5FA]">
          <div className="flex items-center gap-1 p-1 bg-[#EEF5FA] rounded-xl overflow-x-auto">
            {TYPE_FILTERS.map((f) => {
              const active = typeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  aria-pressed={active}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-[#0F5CA8] text-white shadow-sm' : 'text-[#3B556B] hover:text-[#0B253A]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C768C] font-mono tabular-nums">
            <span>{filtered.length} entries</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0F5CA8]">In: {formatCurrency(totals.inflow, currency)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0B253A]">Out: {formatCurrency(totals.outflow, currency)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#C23078]">Saved: {formatCurrency(totals.savings, currency)}</span>
          </div>
        </div>
      </section>

      {/* Ledger List / Table */}
      <section aria-label="Transaction history ledger" className="bg-white border border-[#DDE8F0] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#0B253A]">No matching transactions found</p>
            <p className="text-xs text-[#5C768C] mt-1">
              Try clearing your filters or record a new transaction.
            </p>
            <div className="flex items-center justify-center gap-2.5 mt-4">
              {(search || typeFilter !== 'all' || categoryFilter !== 'all' || paymentFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('all');
                    setCategoryFilter('all');
                    setPaymentFilter('all');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBDCE8] text-xs font-semibold text-[#3B556B] hover:bg-[#EEF5FA]"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAddModal('outflow')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F5CA8] text-white text-xs font-semibold hover:bg-[#0B4B8A] inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Transaction
              </button>
              {onOpenImport && (
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBDCE8] bg-white text-[#0B253A] text-xs font-semibold hover:bg-[#EEF5FA] inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0F5CA8]" aria-hidden="true" />
                  Import Sheet
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop High-Density Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="history-table">
                <thead>
                  <tr className="bg-[#EEF5FA]/70 border-b border-[#DDE8F0] text-xs font-semibold text-[#3B556B]">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FA] text-sm">
                  {filtered.map((tx) => {
                    const isInflow = tx.type === 'inflow';
                    const isSavings = tx.type === 'savings';
                    const typeText = isInflow ? 'Inflow' : isSavings ? 'Savings' : 'Outflow';
                    return (
                      <tr key={tx.id} className="hover:bg-[#F6F9FC] transition-colors">
                        <td className="py-3 px-5 font-mono tabular-nums text-xs text-[#5C768C] whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0B253A]">{tx.title}</p>
                          {tx.note && (
                            <p className="text-xs text-[#5C768C] mt-0.5 truncate max-w-xs">{tx.note}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#3B556B] whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#3B556B] whitespace-nowrap">
                          {tx.paymentMethod ? (
                            <span className="font-medium text-[#0B253A]">{tx.paymentMethod}</span>
                          ) : (
                            <span className="text-[#94A9BA]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              isInflow
                                ? 'text-[#0F5CA8] font-semibold'
                                : isSavings
                                  ? 'text-[#C23078] font-semibold'
                                  : 'text-[#3B556B] font-medium'
                            }
                          >
                            {typeText}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            isInflow
                              ? 'text-[#0F5CA8]'
                              : isSavings
                                ? 'text-[#C23078]'
                                : 'text-[#0B253A]'
                          }`}
                        >
                          {isInflow ? '+' : isSavings ? '→ ' : '-'}
                          {formatCurrency(tx.amount, currency)}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => void onDeleteTransaction(tx)}
                            aria-label={`Delete ${tx.title}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#5C768C] hover:text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Tap-Friendly List (Zero Horizontal Scroll) */}
            <ul className="md:hidden divide-y divide-[#EEF5FA]" data-testid="history-mobile-list">
              {filtered.map((tx) => {
                const isInflow = tx.type === 'inflow';
                const isSavings = tx.type === 'savings';
                const typeText = isInflow ? 'Inflow' : isSavings ? 'Savings' : 'Outflow';
                return (
                  <li key={tx.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0B253A] truncate">{tx.title}</p>
                      <p className="text-xs text-[#5C768C] mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{tx.category}</span>
                        {tx.paymentMethod && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#3B556B] font-medium">{tx.paymentMethod}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatShortDate(tx.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isInflow
                              ? 'text-[#0F5CA8] font-medium'
                              : isSavings
                                ? 'text-[#C23078] font-medium'
                                : 'text-[#5C768C]'
                          }
                        >
                          {typeText}
                        </span>
                      </p>
                      {tx.note && (
                        <p className="text-xs text-[#5C768C] mt-1 truncate">{tx.note}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-sm font-semibold font-mono tabular-nums ${
                          isInflow
                            ? 'text-[#0F5CA8]'
                            : isSavings
                              ? 'text-[#C23078]'
                              : 'text-[#0B253A]'
                        }`}
                      >
                        {isInflow ? '+' : isSavings ? '→ ' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteTransaction(tx)}
                        aria-label={`Delete ${tx.title}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#5C768C] hover:text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
