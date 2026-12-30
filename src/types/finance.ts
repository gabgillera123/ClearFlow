export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'PHP';

export type TransactionType = 'inflow' | 'outflow' | 'savings';

export type ExpenseCategory = string;

export type IncomeCategory = string;

export type SavingsCategory = string;

export type TransactionCategory = string;

export type PaymentMethod = string;

export interface CategoryCatalog {
  outflow: string[];
  inflow: string[];
  savings: string[];
}

export const DEFAULT_PAYMENT_METHODS: readonly string[] = [
  'Cash',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'E-Wallet',
] as const;

export const EXPENSE_CATEGORIES: readonly string[] = [
  'Housing',
  'Groceries',
  'Dining',
  'Transport',
  'Utilities',
  'Health',
  'Entertainment',
  'Shopping',
  'Other',
] as const;

export const INFLOW_CATEGORIES: readonly string[] = [
  'Salary',
  'Freelance',
  'Investments',
  'Other',
] as const;

export const SAVINGS_CATEGORIES: readonly string[] = [
  'Emergency Fund',
  'Savings Transfer',
  'Investments',
  'Other',
] as const;

export const DEFAULT_CATEGORY_CATALOG: CategoryCatalog = {
  outflow: [...EXPENSE_CATEGORIES],
  inflow: [...INFLOW_CATEGORIES],
  savings: [...SAVINGS_CATEGORIES],
};

export const ALL_CATEGORIES: readonly string[] = [
  'Housing',
  'Groceries',
  'Dining',
  'Transport',
  'Utilities',
  'Health',
  'Entertainment',
  'Shopping',
  'Salary',
  'Freelance',
  'Investments',
  'Emergency Fund',
  'Savings Transfer',
  'Other',
] as const;

export const CURRENCIES: readonly { code: CurrencyCode; symbol: string; label: string }[] = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'CAD', symbol: 'C$', label: 'CAD (C$)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)' },
  { code: 'PHP', symbol: '₱', label: 'PHP (₱)' },
] as const;

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: TransactionCategory;
  paymentMethod?: PaymentMethod;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  note?: string;
  savingsGoalId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MonthlyBudget {
  id: string;
  userId: string;
  monthKey: string; // YYYY-MM
  category: ExpenseCategory;
  limitAmount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SavingsGoal {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string; // YYYY-MM-DD
  createdAt?: string;
  updatedAt?: string;
}

export interface UserPreferences {
  currency: CurrencyCode;
  monthlySavingsTarget: number;
  categories?: CategoryCatalog;
  paymentMethods?: string[];
}

export type ActiveTab = 'dashboard' | 'history' | 'budgets' | 'savings';

export interface MonthlySummary {
  monthKey: string;
  totalInflow: number;
  totalOutflow: number;
  totalSavingsTransfers: number;
  netCashflow: number;
  effectiveSaved: number;
  savingsRate: number; // percentage 0-100+
  totalBudgetLimit: number;
  budgetRemaining: number;
  budgetUtilizationPct: number;
}

export type BudgetStatus = 'on_track' | 'near_limit' | 'over_budget';

export interface BudgetCategoryProgress {
  budgetId: string;
  category: ExpenseCategory;
  limitAmount: number;
  spentAmount: number;
  remainingAmount: number;
  percentUsed: number;
  status: BudgetStatus;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  inflow: number;
  outflow: number;
  saved: number;
}

export interface CategorySpendPoint {
  category: ExpenseCategory;
  spent: number;
  budget: number;
  sharePct: number;
}
