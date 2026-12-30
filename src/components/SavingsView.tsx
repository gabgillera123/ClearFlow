import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CurrencyCode, MonthlyTrendPoint, SavingsGoal } from '../types/finance';
import {
  computeSavingsTotals,
  formatAxisCurrency,
  formatCurrency,
  MAX_GOAL_NAME_LENGTH,
} from '../utils/finance';

interface SavingsViewProps {
  selectedMonth: string;
  currency: CurrencyCode;
  goals: readonly SavingsGoal[];
  trendData: readonly MonthlyTrendPoint[];
  monthlySavingsTarget: number;
  onAddGoal: (input: {
    name: string;
    targetAmount: number | string;
    savedAmount: number | string;
    targetDate: string;
  }) => Promise<{ ok: boolean; errors?: Record<string, string> }>;
  onContributeGoal: (goal: SavingsGoal, amount: number, activeMonthKey?: string) => Promise<void>;
  onDeleteGoal: (goal: SavingsGoal) => Promise<void>;
  onUpdateMonthlyTarget: (target: number) => Promise<void>;
}

export function SavingsView({
  selectedMonth,
  currency,
  goals,
  trendData,
  monthlySavingsTarget,
  onAddGoal,
  onContributeGoal,
  onDeleteGoal,
  onUpdateMonthlyTarget,
}: SavingsViewProps) {
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('0');
  const [targetDate, setTargetDate] = useState(`${Number(selectedMonth.slice(0, 4)) + 1}-06-30`);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [customDeposits, setCustomDeposits] = useState<Record<string, string>>({});
  const [targetInput, setTargetInput] = useState(String(monthlySavingsTarget));

  const totals = computeSavingsTotals(goals);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onAddGoal({
      name,
      targetAmount,
      savedAmount,
      targetDate,
    });
    if (!res.ok) {
      setFormErrors(res.errors ?? { name: 'Please review the goal details.' });
      return;
    }
    setName('');
    setTargetAmount('');
    setSavedAmount('0');
    setFormErrors({});
  };

  const handleSaveMonthlyTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetInput);
    if (!Number.isFinite(num) || num < 0) return;
    await onUpdateMonthlyTarget(num);
  };

  return (
    <div className="space-y-6">
      {/* Savings Overview Strip */}
      <section aria-label="Savings overview" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <article className="bg-[#FEF6F9] border border-[#F2C7D7] rounded-2xl p-5">
          <p className="text-sm font-medium text-[#5C203B]">Total Saved Across Goals</p>
          <p
            data-testid="savings-total-saved"
            className="text-2xl font-bold text-[#A63D68] font-mono tabular-nums mt-1.5"
          >
            {formatCurrency(totals.totalSaved, currency)}
          </p>
          <p className="text-xs text-[#6B4B5B] mt-1 font-mono tabular-nums">
            {totals.overallProgressPct.toFixed(1)}% of {formatCurrency(totals.totalTarget, currency)} total target
          </p>
        </article>

        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-5">
          <p className="text-sm font-medium text-[#3B556B]">Active Savings Buckets</p>
          <p className="text-2xl font-bold text-[#0F5CA8] font-mono tabular-nums mt-1.5">
            {goals.length}
          </p>
          <p className="text-xs text-[#5C768C] mt-1">
            Contributions automatically log to your cashflow history
          </p>
        </article>

        <article className="bg-white border border-[#DDE8F0] rounded-2xl p-5">
          <form onSubmit={handleSaveMonthlyTarget} className="space-y-2">
            <label htmlFor="monthly-savings-target" className="block text-sm font-medium text-[#3B556B]">
              Monthly Savings Target ({currency})
            </label>
            <div className="flex items-center gap-2">
              <input
                id="monthly-savings-target"
                type="number"
                inputMode="decimal"
                min="0"
                step="50"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl border border-[#CBDCE8] text-sm font-mono tabular-nums text-[#0B253A] focus:border-[#D97A9F]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-xs font-semibold hover:bg-[#F0C0D3] transition-colors whitespace-nowrap"
              >
                Update
              </button>
            </div>
          </form>
        </article>
      </section>

      {/* Savings Trend Chart + New Goal Form */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <article className="lg:col-span-7 bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#0B253A]">Monthly Savings Momentum</h2>
            <p className="text-xs text-[#5C768C] mt-0.5">
              Net money saved each month over the past six months
            </p>
          </div>
          <div
            className="w-full h-[250px] flex-1"
            role="img"
            aria-label="Area chart displaying monthly savings trend over the last six months"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={[...trendData]} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="savingsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F7D7E3" stopOpacity={0.85} />
                    <stop offset="95%" stopColor="#F7D7E3" stopOpacity={0.12} />
                  </linearGradient>
                </defs>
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
                  formatter={(value: unknown) => [formatCurrency(Number(value ?? 0), currency), 'Saved']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DDE8F0',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="saved"
                  stroke="#D87A9E"
                  strokeWidth={2.5}
                  fill="url(#savingsGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="lg:col-span-5 bg-white border border-[#DDE8F0] rounded-2xl p-5">
          <h2 className="text-base font-bold text-[#0B253A]">Create Savings Goal</h2>
          <p className="text-xs text-[#5C768C] mt-0.5">
            Track dedicated funds for emergencies, travel, or major milestones.
          </p>

          <form onSubmit={handleCreateGoal} noValidate className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="goal-name" className="block text-sm font-medium text-[#0B253A] mb-1">
                Goal name
              </label>
              <input
                id="goal-name"
                type="text"
                maxLength={MAX_GOAL_NAME_LENGTH}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formErrors.name) setFormErrors((p) => ({ ...p, name: '' }));
                }}
                placeholder="e.g., New Car Fund"
                aria-invalid={Boolean(formErrors.name)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBDCE8] text-sm text-[#0B253A] focus:border-[#D97A9F]"
              />
              {formErrors.name && (
                <p role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                  {formErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-target" className="block text-sm font-medium text-[#0B253A] mb-1">
                  Target ({currency})
                </label>
                <input
                  id="goal-target"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  value={targetAmount}
                  onChange={(e) => {
                    setTargetAmount(e.target.value);
                    if (formErrors.targetAmount) setFormErrors((p) => ({ ...p, targetAmount: '' }));
                  }}
                  placeholder="2500"
                  aria-invalid={Boolean(formErrors.targetAmount)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBDCE8] text-sm font-mono tabular-nums text-[#0B253A] focus:border-[#D97A9F]"
                />
                {formErrors.targetAmount && (
                  <p role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                    {formErrors.targetAmount}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="goal-saved" className="block text-sm font-medium text-[#0B253A] mb-1">
                  Already saved
                </label>
                <input
                  id="goal-saved"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={savedAmount}
                  onChange={(e) => setSavedAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBDCE8] text-sm font-mono tabular-nums text-[#0B253A] focus:border-[#D97A9F]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="goal-date" className="block text-sm font-medium text-[#0B253A] mb-1">
                Target date
              </label>
              <input
                id="goal-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBDCE8] text-sm font-mono tabular-nums text-[#0B253A] focus:border-[#D97A9F]"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-sm font-semibold hover:bg-[#F0C0D3] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Savings Goal
            </button>
          </form>
        </article>
      </section>

      {/* Goals Grid */}
      <section aria-label="Savings goals list" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {goals.map((goal) => {
          const pct =
            goal.targetAmount > 0
              ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100))
              : 0;
          const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
          const customVal = customDeposits[goal.id] ?? '';

          return (
            <article
              key={goal.id}
              data-testid={`goal-card-${goal.id}`}
              className="bg-white border border-[#DDE8F0] rounded-2xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#0B253A] truncate">{goal.name}</h3>
                    <p className="text-xs text-[#5C768C] mt-0.5 tabular-nums">
                      Target date: {goal.targetDate}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteGoal(goal)}
                    aria-label={`Delete ${goal.name}`}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#5C768C] hover:text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-1.5">
                    <span className="text-lg font-bold text-[#A63D68] font-mono tabular-nums">
                      {formatCurrency(goal.savedAmount, currency)}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#3B556B] font-semibold">
                      {pct}%
                    </span>
                  </div>
                  <div
                    className="w-full h-2.5 bg-[#EAF3F8] rounded-full overflow-hidden"
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${goal.name} progress`}
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0F5CA8] via-[#7EAEDB] to-[#F7D7E3]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#5C768C] font-mono tabular-nums mt-1.5">
                    {remaining > 0
                      ? `${formatCurrency(remaining, currency)} remaining to reach ${formatCurrency(goal.targetAmount, currency)}`
                      : `Target of ${formatCurrency(goal.targetAmount, currency)} reached`}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#EEF5FA] space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void onContributeGoal(goal, 50, selectedMonth)}
                    aria-label={`Add 50 to ${goal.name}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] text-xs font-semibold hover:bg-[#F0C0D3] transition-colors font-mono tabular-nums whitespace-nowrap"
                  >
                    +{formatCurrency(50, currency).replace(/\.00$/, '')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onContributeGoal(goal, 100, selectedMonth)}
                    aria-label={`Add 100 to ${goal.name}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#E9F3FC] text-[#0F5CA8] text-xs font-semibold hover:bg-[#D7E9FA] transition-colors font-mono tabular-nums whitespace-nowrap"
                  >
                    +{formatCurrency(100, currency).replace(/\.00$/, '')}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const amt = Number(customVal);
                    if (!Number.isFinite(amt) || amt <= 0) return;
                    void onContributeGoal(goal, amt, selectedMonth);
                    setCustomDeposits((prev) => ({ ...prev, [goal.id]: '' }));
                  }}
                  className="flex items-center gap-2"
                >
                  <label htmlFor={`deposit-${goal.id}`} className="sr-only">
                    Custom deposit amount for {goal.name}
                  </label>
                  <input
                    id={`deposit-${goal.id}`}
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="0.01"
                    value={customVal}
                    onChange={(e) =>
                      setCustomDeposits((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    placeholder="Custom amount"
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl border border-[#CBDCE8] text-xs font-mono tabular-nums text-[#0B253A] focus:border-[#D97A9F]"
                  />
                  <button
                    type="submit"
                    aria-label={`Deposit custom amount to ${goal.name}`}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F5CA8] text-white text-xs font-semibold hover:bg-[#0B4B8A] transition-colors whitespace-nowrap"
                  >
                    Add
                  </button>
                </form>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
