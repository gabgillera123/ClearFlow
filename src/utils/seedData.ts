import { MonthlyBudget, SavingsGoal, Transaction, UserPreferences } from '../types/finance';
import { shiftMonthKey } from './finance';

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayDateString().slice(0, 7);
}

export interface LocalFinanceDataset {
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  savingsGoals: SavingsGoal[];
  preferences: UserPreferences;
}

export function createSeedDataset(userId = 'local-user', anchorMonthKey = getCurrentMonthKey()): LocalFinanceDataset {
  const m0 = anchorMonthKey;
  const m1 = shiftMonthKey(anchorMonthKey, -1);
  const m2 = shiftMonthKey(anchorMonthKey, -2);
  const m3 = shiftMonthKey(anchorMonthKey, -3);
  const m4 = shiftMonthKey(anchorMonthKey, -4);
  const m5 = shiftMonthKey(anchorMonthKey, -5);

  const savingsGoals: SavingsGoal[] = [
    {
      id: 'goal_emergency_reserve',
      userId,
      name: 'Emergency Reserve',
      targetAmount: 10000,
      savedAmount: 6850,
      targetDate: `${Number(m0.slice(0, 4)) + 1}-06-30`,
    },
    {
      id: 'goal_coastal_trip',
      userId,
      name: 'Coastal Family Trip',
      targetAmount: 3200,
      savedAmount: 2140,
      targetDate: `${Number(m0.slice(0, 4)) + 1}-08-15`,
    },
    {
      id: 'goal_home_upgrade',
      userId,
      name: 'Home Office & Solar Fund',
      targetAmount: 5000,
      savedAmount: 1950,
      targetDate: `${Number(m0.slice(0, 4)) + 1}-12-01`,
    },
  ];

  const budgets: MonthlyBudget[] = [
    { id: `budget_${m0}_housing`, userId, monthKey: m0, category: 'Housing', limitAmount: 1550 },
    { id: `budget_${m0}_groceries`, userId, monthKey: m0, category: 'Groceries', limitAmount: 550 },
    { id: `budget_${m0}_dining`, userId, monthKey: m0, category: 'Dining', limitAmount: 260 },
    { id: `budget_${m0}_transport`, userId, monthKey: m0, category: 'Transport', limitAmount: 220 },
    { id: `budget_${m0}_utilities`, userId, monthKey: m0, category: 'Utilities', limitAmount: 240 },
    { id: `budget_${m0}_health`, userId, monthKey: m0, category: 'Health', limitAmount: 180 },
    { id: `budget_${m0}_entertainment`, userId, monthKey: m0, category: 'Entertainment', limitAmount: 160 },
    { id: `budget_${m0}_shopping`, userId, monthKey: m0, category: 'Shopping', limitAmount: 240 },
  ];

  const transactions: Transaction[] = [
    // Current month (m0)
    {
      id: 'tx_m0_01',
      userId,
      type: 'inflow',
      title: 'Primary Payroll Deposit',
      amount: 2950,
      category: 'Salary',
      date: `${m0}-01`,
      monthKey: m0,
      note: 'Bi-weekly salary direct deposit',
    },
    {
      id: 'tx_m0_02',
      userId,
      type: 'outflow',
      title: 'Harborview Apartment Rent',
      amount: 1520,
      category: 'Housing',
      paymentMethod: 'Bank Transfer',
      date: `${m0}-02`,
      monthKey: m0,
      note: 'Monthly lease payment',
    },
    {
      id: 'tx_m0_03',
      userId,
      type: 'savings',
      title: 'Auto-Transfer to Emergency Reserve',
      amount: 650,
      category: 'Emergency Fund',
      date: `${m0}-03`,
      monthKey: m0,
      savingsGoalId: 'goal_emergency_reserve',
      note: 'Scheduled monthly reserve contribution',
    },
    {
      id: 'tx_m0_04',
      userId,
      type: 'outflow',
      title: 'Greenleaf Fresh Market',
      amount: 164.8,
      category: 'Groceries',
      paymentMethod: 'Credit Card',
      date: `${m0}-05`,
      monthKey: m0,
      note: 'Weekly produce and pantry restock',
    },
    {
      id: 'tx_m0_05',
      userId,
      type: 'outflow',
      title: 'Pacific Power & Fiber Internet',
      amount: 198.4,
      category: 'Utilities',
      paymentMethod: 'Bank Transfer',
      date: `${m0}-07`,
      monthKey: m0,
      note: 'Electricity + home broadband',
    },
    {
      id: 'tx_m0_06',
      userId,
      type: 'outflow',
      title: 'Metro Transit Monthly Pass',
      amount: 112,
      category: 'Transport',
      paymentMethod: 'Debit Card',
      date: `${m0}-08`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_07',
      userId,
      type: 'inflow',
      title: 'Product Design Consulting',
      amount: 680,
      category: 'Freelance',
      date: `${m0}-10`,
      monthKey: m0,
      note: 'Client invoice #412',
    },
    {
      id: 'tx_m0_08',
      userId,
      type: 'outflow',
      title: 'Bayside Bistro Dinner',
      amount: 84.5,
      category: 'Dining',
      paymentMethod: 'Credit Card',
      date: `${m0}-11`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_09',
      userId,
      type: 'outflow',
      title: 'Trader Joe’s Weekly Groceries',
      amount: 148.2,
      category: 'Groceries',
      paymentMethod: 'Debit Card',
      date: `${m0}-12`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_10',
      userId,
      type: 'inflow',
      title: 'Mid-Month Payroll Deposit',
      amount: 2950,
      category: 'Salary',
      date: `${m0}-15`,
      monthKey: m0,
      note: 'Bi-weekly salary direct deposit',
    },
    {
      id: 'tx_m0_11',
      userId,
      type: 'savings',
      title: 'Coastal Trip Bucket Contribution',
      amount: 450,
      category: 'Savings Transfer',
      date: `${m0}-16`,
      monthKey: m0,
      savingsGoalId: 'goal_coastal_trip',
    },
    {
      id: 'tx_m0_12',
      userId,
      type: 'outflow',
      title: 'Clearview Pharmacy & Dental Co-pay',
      amount: 115,
      category: 'Health',
      paymentMethod: 'Debit Card',
      date: `${m0}-17`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_13',
      userId,
      type: 'outflow',
      title: 'Cedar Roast Coffee & Lunch',
      amount: 62.4,
      category: 'Dining',
      paymentMethod: 'E-Wallet',
      date: `${m0}-18`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_14',
      userId,
      type: 'outflow',
      title: 'Streaming & Book Club Bundle',
      amount: 74,
      category: 'Entertainment',
      paymentMethod: 'Credit Card',
      date: `${m0}-19`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_15',
      userId,
      type: 'outflow',
      title: 'Northside Running Shoes',
      amount: 158.9,
      category: 'Shopping',
      paymentMethod: 'Credit Card',
      date: `${m0}-20`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_16',
      userId,
      type: 'outflow',
      title: 'Harbor Market Groceries',
      amount: 132.6,
      category: 'Groceries',
      paymentMethod: 'Cash',
      date: `${m0}-21`,
      monthKey: m0,
    },
    {
      id: 'tx_m0_17',
      userId,
      type: 'outflow',
      title: 'Rideshare & Fuel Refill',
      amount: 68.5,
      category: 'Transport',
      paymentMethod: 'E-Wallet',
      date: `${m0}-22`,
      monthKey: m0,
    },

    // Prior 5 months for rich cashflow trend chart
    { id: 'tx_m1_01', userId, type: 'inflow', title: 'Monthly Salary & Bonus', amount: 6100, category: 'Salary', date: `${m1}-01`, monthKey: m1 },
    { id: 'tx_m1_02', userId, type: 'outflow', title: 'Monthly Living Expenses', amount: 3680, category: 'Housing', date: `${m1}-14`, monthKey: m1 },
    { id: 'tx_m1_03', userId, type: 'savings', title: 'Monthly Reserve Deposit', amount: 1400, category: 'Emergency Fund', date: `${m1}-20`, monthKey: m1 },

    { id: 'tx_m2_01', userId, type: 'inflow', title: 'Monthly Salary & Consulting', amount: 6350, category: 'Salary', date: `${m2}-01`, monthKey: m2 },
    { id: 'tx_m2_02', userId, type: 'outflow', title: 'Housing, Groceries & Travel', amount: 3920, category: 'Housing', date: `${m2}-15`, monthKey: m2 },
    { id: 'tx_m2_03', userId, type: 'savings', title: 'Index & Reserve Savings', amount: 1500, category: 'Savings Transfer', date: `${m2}-22`, monthKey: m2 },

    { id: 'tx_m3_01', userId, type: 'inflow', title: 'Monthly Salary', amount: 5900, category: 'Salary', date: `${m3}-01`, monthKey: m3 },
    { id: 'tx_m3_02', userId, type: 'outflow', title: 'Monthly Household Spend', amount: 3540, category: 'Groceries', date: `${m3}-12`, monthKey: m3 },
    { id: 'tx_m3_03', userId, type: 'savings', title: 'Emergency Reserve Deposit', amount: 1250, category: 'Emergency Fund', date: `${m3}-21`, monthKey: m3 },

    { id: 'tx_m4_01', userId, type: 'inflow', title: 'Monthly Salary & Dividends', amount: 6040, category: 'Investments', date: `${m4}-01`, monthKey: m4 },
    { id: 'tx_m4_02', userId, type: 'outflow', title: 'Monthly Household Spend', amount: 3790, category: 'Housing', date: `${m4}-16`, monthKey: m4 },
    { id: 'tx_m4_03', userId, type: 'savings', title: 'Goal Contributions', amount: 1180, category: 'Savings Transfer', date: `${m4}-24`, monthKey: m4 },

    { id: 'tx_m5_01', userId, type: 'inflow', title: 'Monthly Salary', amount: 5900, category: 'Salary', date: `${m5}-01`, monthKey: m5 },
    { id: 'tx_m5_02', userId, type: 'outflow', title: 'Monthly Household Spend', amount: 3610, category: 'Housing', date: `${m5}-18`, monthKey: m5 },
    { id: 'tx_m5_03', userId, type: 'savings', title: 'Reserve Deposit', amount: 1100, category: 'Emergency Fund', date: `${m5}-25`, monthKey: m5 },
  ];

  return {
    transactions,
    budgets,
    savingsGoals,
    preferences: {
      currency: 'USD',
      monthlySavingsTarget: 1500,
    },
  };
}
