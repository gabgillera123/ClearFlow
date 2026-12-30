import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BudgetCategoryProgress,
  CurrencyCode,
  ExpenseCategory,
  MonthlyBudget,
  MonthlySummary,
} from '../types/finance';
import { formatAxisCurrency, formatCurrency, formatMonthLabel } from '../utils/finance';
import { CategorySelect } from './CategorySelect';

interface BudgetsViewProps {
  selectedMonth: string;
  currency: CurrencyCode;
  summary: MonthlySummary;
  budgetProgress: readonly BudgetCategoryProgress[];
  budgets: readonly MonthlyBudget[];
  expenseCategories: readonly ExpenseCategory[];
  onAddExpenseCategory: (
    name: string,
  ) => Promise<{ ok: boolean; category?: string; error?: string }>;
  onRemoveExpenseCategory: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onUpsertBudget: (input: {
    category: ExpenseCategory;
    limitAmount: number | string;
    monthKey: string;
  }) => Promise<{ ok: boolean; errors?: Record<string, string> }>;
  onDeleteBudget: (budget: MonthlyBudget) => Promise<void>;
}

const STATUS_META = {
  on_track: { label: 'On track', textClass: 'text-[#A63D68]', barClass: 'bg-[#EDAEC6]' },
  near_limit: { label: 'Near limit', textClass: 'text-[#B45309]', barClass: 'bg-[#D97706]' },
  over_budget: { label: 'Over budget', textClass: 'text-[#C81E1E]', barClass: 'bg-[#C81E1E]' },
} as const;

export function BudgetsView({
  selectedMonth,
  currency,
  summary,
  budgetProgress,
  budgets,
  expenseCategories,
  onAddExpenseCategory,
  onRemoveExpenseCategory,
  onUpsertBudget,
  onDeleteBudget,
}: BudgetsViewProps) {
  const [category, setCategory] = useState<ExpenseCategory>(
    expenseCategories[0] ?? 'Groceries',
  );
  const [limitAmount, setLimitAmount] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState('');

  useEffect(() => {
    if (expenseCategories.length > 0 && !expenseCategories.includes(category)) {
      setCategory(expenseCategories[0]);
    }
  }, [expenseCategories, category]);

  const monthLabel = formatMonthLabel(selectedMonth, 'long');
  const overCount = budgetProgress.filter((b) => b.status === 'over_budget').length;

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onUpsertBudget({
      category,
      limitAmount,
      monthKey: selectedMonth,
    });
    if (!res.ok) {
      setFormErrors(res.errors ?? { limitAmount: 'Enter a valid monthly budget.' });
      return;
    }
    setLimitAmount('');
    setFormErrors({});
  };

  const handleStartEdit = (item: BudgetCategoryProgress) => {
    setEditingId(item.budgetId);
    setEditValue(String(item.limitAmount));
    setEditError('');
  };

  const handleSaveEdit = async (item: BudgetCategoryProgress) => {
    const res = await onUpsertBudget({
      category: item.category,
      limitAmount: editValue,
      monthKey: selectedMonth,
    });
    if (!res.ok) {
      setEditError(res.errors?.limitAmount ?? 'Enter a positive limit.');
      return;
    }
    setEditingId(null);
    setEditValue('');
    setEditError('');
  };

  const chartData = budgetProgress.map((item) => ({
    category: item.category,
    Budget: item.limitAmount,
    Spent: item.spentAmount,
    status: item.status,
  }));

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <section aria-label="Monthly budget summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-5">
          <p className="text-sm font-medium text-[#3B556B]">Total Monthly Budget</p>
          <p
            data-testid="budgets-total-cap"
            className="text-2xl font-bold text-[#0F5CA8] font-mono tabular-nums mt-1.5"
          >
            {formatCurrency(summary.totalBudgetLimit, currency)}
          </p>
          <p className="text-xs text-[#5C768C] mt-1">
            {budgetProgress.length} budgeted categories · {monthLabel}
          </p>
        </article>

        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-5">
          <p className="text-sm font-medium text-[#3B556B]">Spent Against Budget</p>
          <p className="text-2xl font-bold text-[#0B253A] font-mono tabular-nums mt-1.5">
            {formatCurrency(summary.totalOutflow, currency)}
          </p>
          <p className="text-xs text-[#5C768C] mt-1 font-mono tabular-nums">
            {summary.budgetUtilizationPct.toFixed(1)}% of monthly cap used
          </p>
        </article>

        <article
          className={`rounded-2xl p-5 border ${
            summary.budgetRemaining < 0
              ? 'bg-white border-[#DDE8F0]'
              : 'bg-[#FEF6F9] border-[#F2C7D7]'
          }`}
        >
          <p className="text-sm font-medium text-[#5C203B]">Budget Health</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              summary.budgetRemaining < 0 ? 'text-[#C81E1E]' : 'text-[#A63D68]'
            }`}
          >
            {summary.budgetRemaining < 0 ? '-' : ''}
            {formatCurrency(Math.abs(summary.budgetRemaining), currency)}
          </p>
          <p className="text-xs text-[#6B4B5B] mt-1">
            {overCount === 0
              ? 'All categories within monthly cap'
              : `${overCount} ${overCount === 1 ? 'category' : 'categories'} over limit`}
          </p>
        </article>
      </section>

      {/* Budget vs Actual Visual Chart + Add/Update Budget Form */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <article className="lg:col-span-8 bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B253A]">Budget vs. Actual Spending</h2>
              <p className="text-xs text-[#5C768C] mt-0.5">
                Compare each category cap against real spending in {monthLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3.5 text-xs text-[#3B556B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F5CA8]" aria-hidden="true" />
                Budget Limit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F7D7E3] border border-[#E0A3BA]" aria-hidden="true" />
                On Track
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" aria-hidden="true" />
                Near / Over
              </span>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-[#5C768C]">
              Add a category budget to compare planned vs. actual spending.
            </div>
          ) : (
            <div
              className="w-full h-[280px]"
              role="img"
              aria-label="Grouped bar chart comparing monthly budget limits with actual spending by category"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6EFF5" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: '#5C768C', fontSize: 11 }}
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
                    }}
                  />
                  <Bar dataKey="Budget" fill="#0F5CA8" radius={[5, 5, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Spent" radius={[5, 5, 0, 0]} maxBarSize={24}>
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={
                          entry.status === 'over_budget'
                            ? '#C81E1E'
                            : entry.status === 'near_limit'
                              ? '#D97706'
                              : '#F7D7E3'
                        }
                        stroke={entry.status === 'on_track' ? '#E0A3BA' : 'none'}
                        strokeWidth={entry.status === 'on_track' ? 1 : 0}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* Set / Update Category Budget Card */}
        <article className="lg:col-span-4 bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0B253A]">Set Category Cap</h2>
            <p className="text-xs text-[#5C768C] mt-0.5">
              Create or update a spending limit for {monthLabel}.
            </p>

            <form onSubmit={handleAddBudget} noValidate className="mt-4 space-y-4">
              <div>
                <label htmlFor="budget-category" className="block text-sm font-medium text-[#0B253A] mb-1.5">
                  Expense category
                </label>
                <CategorySelect
                  id="budget-category"
                  cashflowType="outflow"
                  categories={expenseCategories}
                  value={category}
                  onChange={setCategory}
                  onAddCategory={onAddExpenseCategory}
                  onRemoveCategory={onRemoveExpenseCategory}
                  accent="blue"
                />
              </div>

              <div>
                <label htmlFor="budget-limit" className="block text-sm font-medium text-[#0B253A] mb-1.5">
                  Monthly limit ({currency})
                </label>
                <input
                  id="budget-limit"
                  type="number"
                  inputMode="decimal"
                  step="1"
                  min="1"
                  value={limitAmount}
                  onChange={(e) => {
                    setLimitAmount(e.target.value);
                    if (formErrors.limitAmount) setFormErrors({});
                  }}
                  placeholder="e.g., 400"
                  aria-invalid={Boolean(formErrors.limitAmount)}
                  aria-describedby={formErrors.limitAmount ? 'budget-limit-err' : undefined}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm font-mono tabular-nums text-[#0B253A] placeholder:text-[#7D95A8] focus:border-[#0F5CA8]"
                />
                {formErrors.limitAmount && (
                  <p id="budget-limit-err" role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                    {formErrors.limitAmount}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Save Category Budget
              </button>
            </form>
          </div>

          <p className="text-xs text-[#5C768C] mt-5 pt-4 border-t border-[#EEF5FA]">
            Categories reaching 80% display a Near limit notice so you can adjust before overspending.
          </p>
        </article>
      </section>

      {/* Detailed Category Progress List */}
      <section aria-label="Category budget breakdown" className="bg-white border border-[#DDE8F0] rounded-2xl p-5">
        <div className="pb-3 border-b border-[#EEF5FA]">
          <h2 className="text-base font-bold text-[#0B253A]">Category Limits &amp; Progress</h2>
          <p className="text-xs text-[#5C768C] mt-0.5">
            Sorted from highest utilization to lowest for {monthLabel}
          </p>
        </div>

        {budgetProgress.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#5C768C]">
            No category limits configured for {monthLabel} yet. Use the form above to add one.
          </p>
        ) : (
          <ul className="divide-y divide-[#EEF5FA]" data-testid="budget-list">
            {budgetProgress.map((item) => {
              const meta = STATUS_META[item.status];
              const pctCapped = Math.min(100, item.percentUsed);
              const isEditing = editingId === item.budgetId;
              const rawBudget = budgets.find((b) => b.id === item.budgetId);

              return (
                <li key={item.budgetId} className="py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-[#0B253A]">{item.category}</h3>
                        <span aria-hidden="true" className="text-[#CBDCE8]">·</span>
                        <span className={`text-xs font-semibold ${meta.textClass}`}>{meta.label}</span>
                        <span aria-hidden="true" className="text-[#CBDCE8]">·</span>
                        <span className="text-xs font-mono tabular-nums text-[#5C768C]">
                          {item.percentUsed.toFixed(0)}% used
                        </span>
                      </div>
                      <p className="text-xs text-[#5C768C] font-mono tabular-nums mt-0.5">
                        {formatCurrency(item.spentAmount, currency)} spent of{' '}
                        {formatCurrency(item.limitAmount, currency)} (
                        {item.remainingAmount >= 0
                          ? `${formatCurrency(item.remainingAmount, currency)} left`
                          : `${formatCurrency(Math.abs(item.remainingAmount), currency)} over`}
                        )
                      </p>
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <label htmlFor={`edit-budget-${item.budgetId}`} className="sr-only">
                          New monthly limit for {item.category}
                        </label>
                        <input
                          id={`edit-budget-${item.budgetId}`}
                          type="number"
                          inputMode="decimal"
                          min="1"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-28 min-h-[44px] px-3 py-1.5 rounded-xl border border-[#0F5CA8] text-sm font-mono tabular-nums text-[#0B253A]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(item)}
                          aria-label={`Save ${item.category} budget`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] hover:bg-[#F0C0D3]"
                        >
                          <Check className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditError('');
                          }}
                          aria-label={`Cancel editing ${item.category} budget`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#CBDCE8] text-[#3B556B] hover:bg-[#EEF5FA]"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={`Edit ${item.category} budget`}
                          className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold text-[#0F5CA8] hover:bg-[#E9F3FC] transition-colors whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit cap
                        </button>
                        {rawBudget && (
                          <button
                            type="button"
                            onClick={() => void onDeleteBudget(rawBudget)}
                            aria-label={`Remove ${item.category} budget`}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#5C768C] hover:text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing && editError && (
                    <p role="alert" className="text-xs font-medium text-[#C81E1E]">
                      {editError}
                    </p>
                  )}

                  <div
                    className="w-full h-2.5 bg-[#EAF3F8] rounded-full overflow-hidden"
                    role="progressbar"
                    aria-valuenow={Math.round(pctCapped)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${item.category} budget utilization`}
                  >
                    <div
                      className={`h-full rounded-full ${meta.barClass}`}
                      style={{ width: `${pctCapped}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
