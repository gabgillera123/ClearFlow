import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBudgetProgress,
  computeCategoryBreakdown,
  computeMonthlyCashflowTrend,
  computeMonthlySummary,
  computeSavingsTotals,
  filterTransactions,
  formatAxisCurrency,
  formatCurrency,
  getBudgetStatus,
  shiftMonthKey,
  validateBudgetInput,
  validateSavingsGoalInput,
  validateTransactionInput,
} from './finance';
import { createSeedDataset } from './seedData';

test('computeMonthlySummary accurately totals inflow, outflow, savings, and budget remaining', () => {
  const dataset = createSeedDataset('u1', '2026-12');
  const summary = computeMonthlySummary(dataset.transactions, dataset.budgets, '2026-12');

  // Inflows in m0: 2950 + 680 + 2950 = 6580
  assert.equal(summary.totalInflow, 6580);
  // Outflows in m0: 1520 + 164.8 + 198.4 + 112 + 84.5 + 148.2 + 115 + 62.4 + 74 + 158.9 + 132.6 + 68.5 = 2839.3
  assert.equal(summary.totalOutflow, 2839.3);
  // Savings transfers in m0: 650 + 450 = 1100
  assert.equal(summary.totalSavingsTransfers, 1100);
  assert.equal(summary.netCashflow, 3740.7);
  assert.equal(summary.effectiveSaved, 3740.7);
  // Total budgets: 1550 + 550 + 260 + 220 + 240 + 180 + 160 + 240 = 3400
  assert.equal(summary.totalBudgetLimit, 3400);
  assert.equal(summary.budgetRemaining, 560.7);
});

test('getBudgetStatus classifies on_track, near_limit, and over_budget properly', () => {
  assert.equal(getBudgetStatus(100, 200), 'on_track');
  assert.equal(getBudgetStatus(160, 200), 'near_limit');
  assert.equal(getBudgetStatus(200, 200), 'near_limit');
  assert.equal(getBudgetStatus(201, 200), 'over_budget');
});

test('computeBudgetProgress calculates per-category spend and sorts by highest utilization', () => {
  const dataset = createSeedDataset('u1', '2026-12');
  const progress = computeBudgetProgress(dataset.transactions, dataset.budgets, '2026-12');

  assert.equal(progress.length, 8);
  // Housing is 1520 / 1550 = 98.06% (near_limit)
  assert.equal(progress[0].category, 'Housing');
  assert.equal(progress[0].spentAmount, 1520);
  assert.equal(progress[0].remainingAmount, 30);
  assert.equal(progress[0].status, 'near_limit');

  const groceries = progress.find((p) => p.category === 'Groceries');
  assert.ok(groceries);
  // 164.8 + 148.2 + 132.6 = 445.6 / 550 = 81.02%
  assert.equal(groceries.spentAmount, 445.6);
  assert.equal(groceries.status, 'near_limit');
});

test('computeMonthlyCashflowTrend returns 6 chronologically ordered months', () => {
  const dataset = createSeedDataset('u1', '2026-12');
  const trend = computeMonthlyCashflowTrend(dataset.transactions, '2026-12', 6);
  assert.equal(trend.length, 6);
  assert.equal(trend[0].monthKey, '2026-07');
  assert.equal(trend[5].monthKey, '2026-12');
  assert.equal(trend[5].inflow, 6580);
  assert.equal(trend[5].outflow, 2839.3);
});

test('computeCategoryBreakdown sums spend share to ~100%', () => {
  const dataset = createSeedDataset('u1', '2026-12');
  const breakdown = computeCategoryBreakdown(dataset.transactions, dataset.budgets, '2026-12');
  const totalShare = breakdown.reduce((sum, item) => sum + item.sharePct, 0);
  assert.ok(totalShare >= 99.8 && totalShare <= 100.2, `Expected total share ~100, got ${totalShare}`);
});

test('filterTransactions filters by search, type, category, and month', () => {
  const dataset = createSeedDataset('u1', '2026-12');

  const inflows = filterTransactions(dataset.transactions, {
    search: '',
    type: 'inflow',
    category: 'all',
    monthKey: '2026-12',
  });
  assert.equal(inflows.length, 3);

  const coffee = filterTransactions(dataset.transactions, {
    search: 'cedar roast',
    type: 'all',
    category: 'all',
    monthKey: '2026-12',
  });
  assert.equal(coffee.length, 1);
  assert.equal(coffee[0].amount, 62.4);
});

test('computeSavingsTotals aggregates saved balance and progress percentage', () => {
  const dataset = createSeedDataset('u1', '2026-12');
  const totals = computeSavingsTotals(dataset.savingsGoals);
  assert.equal(totals.totalSaved, 10940);
  assert.equal(totals.totalTarget, 18200);
  assert.equal(totals.overallProgressPct, 60.11);
});

test('validateTransactionInput rejects empty titles, zero/negative amounts, and bad dates', () => {
  const bad = validateTransactionInput({
    type: 'outflow',
    title: '   ',
    amount: 0,
    category: 'Dining',
    date: 'not-a-date',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.amount);
  assert.ok(bad.errors.date);

  const good = validateTransactionInput({
    type: 'outflow',
    title: 'Neighborhood Bakery',
    amount: '18.50',
    category: 'Dining',
    date: '2026-12-23',
    note: 'Sourdough loaf',
  });
  assert.equal(good.valid, true);
  assert.equal(good.sanitized?.amount, 18.5);
  assert.equal(good.sanitized?.monthKey, '2026-12');
});

test('validateBudgetInput and validateSavingsGoalInput reject invalid inputs', () => {
  assert.equal(
    validateBudgetInput({ category: 'Dining', limitAmount: -10, monthKey: '2026-12' }).valid,
    false,
  );
  assert.equal(
    validateBudgetInput({ category: 'Dining', limitAmount: 300, monthKey: '2026-12' }).valid,
    true,
  );
  assert.equal(
    validateSavingsGoalInput({
      name: '',
      targetAmount: 0,
      savedAmount: -5,
      targetDate: 'bad',
    }).valid,
    false,
  );
  assert.equal(
    validateSavingsGoalInput({
      name: 'New Laptop',
      targetAmount: 1800,
      savedAmount: 400,
      targetDate: '2027-04-01',
    }).valid,
    true,
  );
});

test('shiftMonthKey handles year boundaries and formatCurrency/formatAxisCurrency format USD cleanly', () => {
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(formatCurrency(1234.5, 'USD'), '$1,234.50');
  assert.equal(formatAxisCurrency(0, 'USD'), '$0');
  assert.equal(formatAxisCurrency(400, 'USD'), '$400');
  assert.equal(formatAxisCurrency(1600, 'USD'), '$1.6K');
  assert.equal(formatAxisCurrency(8000, 'USD'), '$8K');
});
