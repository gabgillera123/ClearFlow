import React from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  PiggyBank,
  Plus,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ActiveTab,
  CategorySpendPoint,
  CurrencyCode,
  MonthlySummary,
  MonthlyTrendPoint,
  SavingsGoal,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  formatAxisCurrency,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
} from '../utils/finance';

interface DashboardViewProps {
  selectedMonth: string;
  currency: CurrencyCode;
  summary: MonthlySummary;
  trendData: readonly MonthlyTrendPoint[];
  categoryBreakdown: readonly CategorySpendPoint[];
  recentTransactions: readonly Transaction[];
  savingsGoals: readonly SavingsGoal[];
  monthlySavingsTarget: number;
  isCloudMode: boolean;
  isEmptyWorkspace: boolean;
  hasLocalDataToSync?: boolean;
  onShiftMonth: (delta: number) => void;
  onOpenAddModal: (type: TransactionType) => void;
  onOpenImport?: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onLoadStarterData?: () => void;
  onSyncLocalData?: () => void;
}

const CHART_COLORS = [
  '#0F5CA8', // Deep Ocean Blue
  '#F7D7E3', // Baby Pink
  '#2B7EC9', // Mid Cerulean
  '#EDAEC6', // Soft Blush Pink
  '#4A90C2', // Steel Blue
  '#E088AA', // Pastel Rose Pink
  '#74A9D6', // Soft Sky Blue
  '#FBE8F0', // Powder Pink
  '#94B8D4', // Muted Slate Blue
];

export function DashboardView({
  selectedMonth,
  currency,
  summary,
  trendData,
  categoryBreakdown,
  recentTransactions,
  savingsGoals,
  monthlySavingsTarget,
  isCloudMode,
  isEmptyWorkspace,
  hasLocalDataToSync,
  onShiftMonth,
  onOpenAddModal,
  onOpenImport,
  onNavigateTab,
  onLoadStarterData,
  onSyncLocalData,
}: DashboardViewProps) {
  const monthLabel = formatMonthLabel(selectedMonth, 'long');
  const budgetOver = summary.budgetRemaining < 0;
  const savingsTargetPct =
    monthlySavingsTarget > 0
      ? Math.min(100, Math.round((summary.effectiveSaved / monthlySavingsTarget) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Month Switcher & Quick-Action Accessibility Toolbar */}
      <section
        aria-label="Month navigation and quick actions"
        className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white border border-[#DDE8F0] rounded-2xl p-4 sm:p-5"
      >
        <div className="flex items-center justify-between md:justify-start gap-3">
          <button
            type="button"
            onClick={() => onShiftMonth(-1)}
            aria-label="Previous month"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DDE8F0] text-[#0B253A] hover:bg-[#EEF5FA] transition-colors"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="text-center md:text-left min-w-[152px]">
            <p className="text-xs font-medium text-[#5C768C]">Active reporting month</p>
            <h2 className="text-lg font-bold text-[#0B253A] tracking-tight">{monthLabel}</h2>
          </div>
          <button
            type="button"
            onClick={() => onShiftMonth(1)}
            aria-label="Next month"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DDE8F0] text-[#0B253A] hover:bg-[#EEF5FA] transition-colors"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* High-accessibility direct shortcuts */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenAddModal('outflow')}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl bg-[#0F5CA8] text-white text-xs sm:text-sm font-semibold hover:bg-[#0B4B8A] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Log Expense</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenAddModal('inflow')}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl bg-[#E9F3FC] text-[#0F5CA8] text-xs sm:text-sm font-semibold hover:bg-[#D7E9FA] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <ArrowDownLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Log Income</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenAddModal('savings')}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-xs sm:text-sm font-semibold hover:bg-[#F0C0D3] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <PiggyBank className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add Savings</span>
          </button>
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border border-[#CBDCE8] bg-white text-[#0B253A] text-xs sm:text-sm font-semibold hover:bg-[#EEF5FA] hover:border-[#0F5CA8] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#0F5CA8] shrink-0" aria-hidden="true" />
              <span>Import Sheet</span>
            </button>
          )}
        </div>
      </section>

      {/* Empty Cloud Account Prompt (explicit user action only) */}
      {isEmptyWorkspace && (
        <section
          aria-label="Get started"
          className="bg-white border border-[#DDE8F0] rounded-2xl p-6 text-center"
        >
          <h3 className="text-base font-bold text-[#0B253A]">Your financial ledger is ready</h3>
          <p className="text-sm text-[#3B556B] mt-1 max-w-md mx-auto">
            Start by recording your first expense or income entry, or load a starter set of sample
            budgets and savings goals.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
            <button
              type="button"
              onClick={() => onOpenAddModal('outflow')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Log First Transaction
            </button>
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-[#0B253A] text-sm font-semibold hover:bg-[#EEF5FA] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-[#0F5CA8]" aria-hidden="true" />
                Import Excel / CSV
              </button>
            )}
            {isCloudMode && hasLocalDataToSync && onSyncLocalData && (
              <button
                type="button"
                onClick={onSyncLocalData}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-sm font-semibold hover:bg-[#F0C0D3] transition-colors whitespace-nowrap"
              >
                Sync Local Data to Cloud
              </button>
            )}
            {isCloudMode && onLoadStarterData && (
              <button
                type="button"
                onClick={onLoadStarterData}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBDCE8] text-sm font-semibold text-[#0B253A] hover:bg-[#EEF5FA] transition-colors whitespace-nowrap"
              >
                Load Starter Sample Data
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4-Column KPI Summary Strip (2x2 on phone for instant above-the-fold overview) */}
      <section aria-label="Monthly financial overview" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Net Saved */}
        <article className="bg-[#FEF6F9] border border-[#F2C7D7] rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-medium text-[#5C203B] truncate">Saved</h3>
            <span className="text-[11px] sm:text-xs font-semibold text-[#A63D68] tabular-nums whitespace-nowrap">
              {summary.savingsRate.toFixed(0)}% rate
            </span>
          </div>
          <p
            data-testid="kpi-saved"
            className="text-lg sm:text-[1.75rem] font-bold text-[#A63D68] font-mono tabular-nums mt-1.5 sm:mt-2 tracking-tight truncate"
          >
            {formatCurrency(summary.effectiveSaved, currency)}
          </p>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-[#F7D7E3] flex items-center justify-between gap-1 text-[11px] sm:text-xs text-[#6B4B5B]">
            <span className="truncate">Goal {formatAxisCurrency(monthlySavingsTarget, currency)}</span>
            <span className="font-mono tabular-nums font-medium text-[#5C203B] whitespace-nowrap">
              {savingsTargetPct}%
            </span>
          </div>
        </article>

        {/* KPI 2: Total Inflow */}
        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-medium text-[#3B556B] truncate">Inflow</h3>
            <span className="text-[11px] sm:text-xs font-medium text-[#0F5CA8] whitespace-nowrap">Income</span>
          </div>
          <p
            data-testid="kpi-inflow"
            className="text-lg sm:text-[1.75rem] font-bold text-[#0F5CA8] font-mono tabular-nums mt-1.5 sm:mt-2 tracking-tight truncate"
          >
            {formatCurrency(summary.totalInflow, currency)}
          </p>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-[#EEF5FA] flex items-center justify-between gap-1 text-[11px] sm:text-xs text-[#5C768C]">
            <span className="truncate">Net flow</span>
            <span
              className={`font-mono tabular-nums font-medium whitespace-nowrap ${
                summary.netCashflow >= 0 ? 'text-[#A63D68]' : 'text-[#C81E1E]'
              }`}
            >
              {summary.netCashflow >= 0 ? '+' : ''}
              {formatAxisCurrency(summary.netCashflow, currency)}
            </span>
          </div>
        </article>

        {/* KPI 3: Total Outflow */}
        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-medium text-[#3B556B] truncate">Outflow</h3>
            <span className="text-[11px] sm:text-xs font-medium text-[#3B556B] whitespace-nowrap">Expenses</span>
          </div>
          <p
            data-testid="kpi-outflow"
            className="text-lg sm:text-[1.75rem] font-bold text-[#0B253A] font-mono tabular-nums mt-1.5 sm:mt-2 tracking-tight truncate"
          >
            {formatCurrency(summary.totalOutflow, currency)}
          </p>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-[#EEF5FA] flex items-center justify-between gap-1 text-[11px] sm:text-xs text-[#5C768C]">
            <span className="truncate">Transfers</span>
            <span className="font-mono tabular-nums font-medium text-[#A63D68] whitespace-nowrap">
              {formatAxisCurrency(summary.totalSavingsTransfers, currency)}
            </span>
          </div>
        </article>

        {/* KPI 4: Monthly Budget Remaining */}
        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-medium text-[#3B556B] truncate">Budget</h3>
            <span
              className={`text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                budgetOver ? 'text-[#C81E1E]' : 'text-[#A63D68]'
              }`}
            >
              {budgetOver ? 'Over' : 'Left'}
            </span>
          </div>
          <p
            data-testid="kpi-budget-remaining"
            className={`text-lg sm:text-[1.75rem] font-bold font-mono tabular-nums mt-1.5 sm:mt-2 tracking-tight truncate ${
              budgetOver ? 'text-[#C81E1E]' : 'text-[#0B253A]'
            }`}
          >
            {formatCurrency(Math.abs(summary.budgetRemaining), currency)}
          </p>
          <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-[#EEF5FA] flex items-center justify-between gap-1 text-[11px] sm:text-xs text-[#5C768C]">
            <span className="truncate">Cap {formatAxisCurrency(summary.totalBudgetLimit, currency)}</span>
            <span className="font-mono tabular-nums font-medium text-[#3B556B] whitespace-nowrap">
              {summary.budgetUtilizationPct.toFixed(0)}%
            </span>
          </div>
        </article>
      </section>

      {/* Charts Row: 6-Month Cashflow & Monthly Expense Breakdown */}
      <section aria-label="Visual budgeting charts" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Cashflow Inflow vs Outflow Chart */}
        <article className="lg:col-span-7 bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0B253A]">Inflow vs. Outflow &amp; Savings</h3>
              <p className="text-xs text-[#5C768C] mt-0.5">
                Six-month comparison of money coming in, spent, and saved
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#3B556B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F5CA8]" aria-hidden="true" />
                Inflow
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#7AA6C9]" aria-hidden="true" />
                Outflow
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F7D7E3] border border-[#E0A3BA]" aria-hidden="true" />
                Saved
              </span>
            </div>
          </div>

          <div className="w-full h-[260px] sm:h-[280px]" role="img" aria-label="Bar chart showing monthly inflow, outflow, and savings across the last six months">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...trendData]} margin={{ top: 8, right: 12, left: 4, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EFF5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#5C768C', fontSize: 12 }}
                  axisLine={{ stroke: '#DDE8F0' }}
                  tickLine={false}
                />
                <YAxis
                  width={54}
                  tick={{ fill: '#5C768C', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatAxisCurrency(Number(v), currency)}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrency(Number(value ?? 0), currency),
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DDE8F0',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#0B253A',
                  }}
                />
                <Bar dataKey="inflow" name="Inflow" fill="#0F5CA8" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="outflow" name="Outflow" fill="#7AA6C9" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="saved" name="Saved" fill="#F7D7E3" stroke="#E0A3BA" strokeWidth={1} radius={[5, 5, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Spending by Category Donut */}
        <article className="lg:col-span-5 bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-base font-bold text-[#0B253A]">Monthly Spending Mix</h3>
              <p className="text-xs text-[#5C768C] mt-0.5">Expenses by category in {monthLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('budgets')}
              className="min-h-[40px] px-2.5 text-xs font-semibold text-[#0F5CA8] hover:text-[#0B4B8A] inline-flex items-center gap-1 whitespace-nowrap"
            >
              Budgets
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {categoryBreakdown.filter((c) => c.spent > 0).length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm font-medium text-[#3B556B]">No expenses recorded for {monthLabel}</p>
              <button
                type="button"
                onClick={() => onOpenAddModal('outflow')}
                className="mt-3 min-h-[44px] px-4 py-2 rounded-xl bg-[#E9F3FC] text-[#0F5CA8] text-xs font-semibold hover:bg-[#D7E9FA] transition-colors"
              >
                Log an Expense
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-4 items-center flex-1">
              <div className="h-[190px] w-full" role="img" aria-label="Donut chart of monthly spending by category">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.filter((c) => c.spent > 0)}
                      dataKey="spent"
                      nameKey="category"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryBreakdown
                        .filter((c) => c.spent > 0)
                        .map((entry, idx) => (
                          <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) => formatCurrency(Number(value ?? 0), currency)}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DDE8F0',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="space-y-2.5 text-xs">
                {categoryBreakdown
                  .filter((c) => c.spent > 0)
                  .slice(0, 6)
                  .map((item, idx) => (
                    <li key={item.category} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0 text-[#0B253A] font-medium">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0 ring-1 ring-inset ring-black/10"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.category}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#3B556B] shrink-0">
                        {formatCurrency(item.spent, currency)} · {item.sharePct.toFixed(0)}%
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </article>
      </section>

      {/* Bottom Accessibility Hub Row: Recent Spending History + Savings Goals */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Spending & Cashflow */}
        <article className="lg:col-span-7 bg-white border border-[#DDE8F0] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF5FA]">
            <div>
              <h3 className="text-base font-bold text-[#0B253A]">Recent Activity</h3>
              <p className="text-xs text-[#5C768C] mt-0.5">Latest entries in {monthLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              className="min-h-[44px] px-3 text-xs font-semibold text-[#0F5CA8] hover:text-[#0B4B8A] inline-flex items-center gap-1 whitespace-nowrap"
            >
              Full history
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[#5C768C]">No transactions logged for {monthLabel} yet.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF5FA]" data-testid="dashboard-recent-list">
              {recentTransactions.slice(0, 6).map((tx) => {
                const isInflow = tx.type === 'inflow';
                const isSavings = tx.type === 'savings';
                const typeLabel = isInflow ? 'Inflow' : isSavings ? 'Savings' : 'Outflow';
                return (
                  <li
                    key={tx.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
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
                                ? 'text-[#A63D68] font-medium'
                                : 'text-[#5C768C]'
                          }
                        >
                          {typeLabel}
                        </span>
                      </p>
                    </div>
                    <p
                      className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${
                        isInflow
                          ? 'text-[#0F5CA8]'
                          : isSavings
                            ? 'text-[#A63D68]'
                            : 'text-[#0B253A]'
                      }`}
                    >
                      {isInflow ? '+' : isSavings ? '→ ' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        {/* Savings Goals Snapshot */}
        <article className="lg:col-span-5 bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF5FA]">
              <div>
                <h3 className="text-base font-bold text-[#0B253A]">Savings Buckets</h3>
                <p className="text-xs text-[#5C768C] mt-0.5">Progress toward your targets</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('savings')}
                className="min-h-[44px] px-3 text-xs font-semibold text-[#A63D68] hover:text-[#5C203B] inline-flex items-center gap-1 whitespace-nowrap"
              >
                Manage savings
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {savingsGoals.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-[#5C768C]">No savings goals yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('savings')}
                  className="mt-3 min-h-[44px] px-4 py-2 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-xs font-semibold hover:bg-[#F0C0D3]"
                >
                  Create a Savings Goal
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#EEF5FA]">
                {savingsGoals.slice(0, 4).map((goal) => {
                  const pct =
                    goal.targetAmount > 0
                      ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100))
                      : 0;
                  return (
                    <li key={goal.id} className="py-3.5 space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0B253A] truncate">
                          {goal.name}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-[#A63D68] shrink-0">
                          {pct}%
                        </span>
                      </div>
                      <div
                        className="w-full h-2.5 bg-[#EAF3F8] rounded-full overflow-hidden"
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${goal.name} savings progress`}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0F5CA8] via-[#7EAEDB] to-[#F7D7E3]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#5C768C] font-mono tabular-nums">
                        <span>{formatCurrency(goal.savedAmount, currency)} saved</span>
                        <span>of {formatCurrency(goal.targetAmount, currency)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
