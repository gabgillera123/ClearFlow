import {
  BudgetCategoryProgress,
  BudgetStatus,
  CategoryCatalog,
  CategorySpendPoint,
  CurrencyCode,
  DEFAULT_CATEGORY_CATALOG,
  DEFAULT_PAYMENT_METHODS,
  ExpenseCategory,
  MonthlyBudget,
  MonthlySummary,
  MonthlyTrendPoint,
  PaymentMethod,
  SavingsGoal,
  Transaction,
  TransactionCategory,
  TransactionType,
} from '../types/finance';

export const MAX_TITLE_LENGTH = 120;
export const MAX_NOTE_LENGTH = 300;
export const MAX_GOAL_NAME_LENGTH = 80;
export const MAX_CATEGORY_LENGTH = 40;
export const MAX_CATEGORIES_PER_TYPE = 30;
export const MAX_PAYMENT_METHOD_LENGTH = 40;
export const MAX_PAYMENT_METHODS = 20;
export const MAX_AMOUNT = 100000000;
export const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const MONTH_KEY_REGEX = /^[0-9]{4}-[0-9]{2}$/;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toMonthKey(dateString: string): string {
  if (!DATE_REGEX.test(dateString)) {
    return dateString.slice(0, 7);
  }
  return dateString.slice(0, 7);
}

export function formatMonthLabel(monthKey: string, style: 'short' | 'long' = 'long'): string {
  if (!MONTH_KEY_REGEX.test(monthKey)) return monthKey;
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  const name = style === 'short' ? MONTH_SHORT_NAMES[monthIdx] : MONTH_LONG_NAMES[monthIdx];
  return style === 'short' ? `${name} '${yearStr.slice(2)}` : `${name} ${yearStr}`;
}

export function formatShortDate(dateString: string): string {
  if (!DATE_REGEX.test(dateString)) return dateString;
  const [, monthStr, dayStr] = dateString.split('-');
  const monthIdx = Number(monthStr) - 1;
  const day = Number(dayStr);
  if (monthIdx < 0 || monthIdx > 11) return dateString;
  return `${MONTH_SHORT_NAMES[monthIdx]} ${day}`;
}

export function getRecentMonthKeys(referenceMonthKey: string, count = 6): string[] {
  if (!MONTH_KEY_REGEX.test(referenceMonthKey)) return [];
  const [yearNum, monthNum] = referenceMonthKey.split('-').map(Number);
  const result: string[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const d = new Date(Date.UTC(yearNum, monthNum - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    result.push(`${y}-${m}`);
  }
  return result;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  if (!MONTH_KEY_REGEX.test(monthKey)) return monthKey;
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(yearNum, monthNum - 1 + deltaMonths, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD', compact = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: compact && Math.abs(safe) >= 10000 ? 'compact' : 'standard',
      minimumFractionDigits: compact && Math.abs(safe) >= 10000 ? 1 : 2,
      maximumFractionDigits: compact && Math.abs(safe) >= 10000 ? 1 : 2,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)}`;
  }
}

export function formatAxisCurrency(amount: number, currency: CurrencyCode = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: Math.abs(safe) >= 1000 ? 'compact' : 'standard',
      minimumFractionDigits: 0,
      maximumFractionDigits: Math.abs(safe) >= 1000 ? 1 : 0,
    }).format(safe);
  } catch {
    return `$${Math.round(safe)}`;
  }
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeMonthlySummary(
  transactions: readonly Transaction[],
  budgets: readonly MonthlyBudget[],
  monthKey: string,
): MonthlySummary {
  const monthTxs = transactions.filter((t) => t.monthKey === monthKey);
  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey);

  let totalInflow = 0;
  let totalOutflow = 0;
  let totalSavingsTransfers = 0;

  for (const tx of monthTxs) {
    if (tx.type === 'inflow') {
      totalInflow += tx.amount;
    } else if (tx.type === 'outflow') {
      totalOutflow += tx.amount;
    } else if (tx.type === 'savings') {
      totalSavingsTransfers += tx.amount;
    }
  }

  totalInflow = roundMoney(totalInflow);
  totalOutflow = roundMoney(totalOutflow);
  totalSavingsTransfers = roundMoney(totalSavingsTransfers);

  // Net cashflow is total inflow minus expenses (outflow); savings transfers are tracked as kept money.
  const netCashflow = roundMoney(totalInflow - totalOutflow);
  // Effective saved is explicit savings allocations plus remaining unspent inflow (or net cashflow if higher)
  const effectiveSaved = roundMoney(Math.max(totalSavingsTransfers, netCashflow));
  const savingsRate = totalInflow > 0 ? roundMoney((effectiveSaved / totalInflow) * 100) : 0;

  const totalBudgetLimit = roundMoney(monthBudgets.reduce((sum, b) => sum + b.limitAmount, 0));
  const budgetRemaining = roundMoney(totalBudgetLimit - totalOutflow);
  const budgetUtilizationPct =
    totalBudgetLimit > 0 ? roundMoney((totalOutflow / totalBudgetLimit) * 100) : 0;

  return {
    monthKey,
    totalInflow,
    totalOutflow,
    totalSavingsTransfers,
    netCashflow,
    effectiveSaved,
    savingsRate,
    totalBudgetLimit,
    budgetRemaining,
    budgetUtilizationPct,
  };
}

export function getBudgetStatus(spentAmount: number, limitAmount: number): BudgetStatus {
  if (limitAmount <= 0) return spentAmount > 0 ? 'over_budget' : 'on_track';
  const ratio = spentAmount / limitAmount;
  if (ratio > 1) return 'over_budget';
  if (ratio >= 0.8) return 'near_limit';
  return 'on_track';
}

export function computeBudgetProgress(
  transactions: readonly Transaction[],
  budgets: readonly MonthlyBudget[],
  monthKey: string,
): BudgetCategoryProgress[] {
  const monthOutflows = transactions.filter((t) => t.monthKey === monthKey && t.type === 'outflow');
  const spentByCategory = new Map<ExpenseCategory, number>();

  for (const tx of monthOutflows) {
    const cat = tx.category.trim() || 'Other';
    spentByCategory.set(cat, roundMoney((spentByCategory.get(cat) ?? 0) + tx.amount));
  }

  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey);

  return monthBudgets
    .map((b) => {
      const spentAmount = spentByCategory.get(b.category) ?? 0;
      const remainingAmount = roundMoney(b.limitAmount - spentAmount);
      const percentUsed = b.limitAmount > 0 ? roundMoney((spentAmount / b.limitAmount) * 100) : 0;
      const status = getBudgetStatus(spentAmount, b.limitAmount);
      return {
        budgetId: b.id,
        category: b.category,
        limitAmount: b.limitAmount,
        spentAmount,
        remainingAmount,
        percentUsed,
        status,
      };
    })
    .sort((a, b) => b.percentUsed - a.percentUsed);
}

export function computeMonthlyCashflowTrend(
  transactions: readonly Transaction[],
  referenceMonthKey: string,
  months = 6,
): MonthlyTrendPoint[] {
  const keys = getRecentMonthKeys(referenceMonthKey, months);
  return keys.map((monthKey) => {
    let inflow = 0;
    let outflow = 0;
    let savingsTransfers = 0;

    for (const tx of transactions) {
      if (tx.monthKey !== monthKey) continue;
      if (tx.type === 'inflow') inflow += tx.amount;
      else if (tx.type === 'outflow') outflow += tx.amount;
      else if (tx.type === 'savings') savingsTransfers += tx.amount;
    }

    inflow = roundMoney(inflow);
    outflow = roundMoney(outflow);
    const saved = roundMoney(Math.max(0, Math.max(savingsTransfers, inflow - outflow)));

    return {
      monthKey,
      label: formatMonthLabel(monthKey, 'short'),
      inflow,
      outflow,
      saved,
    };
  });
}

export function computeCategoryBreakdown(
  transactions: readonly Transaction[],
  budgets: readonly MonthlyBudget[],
  monthKey: string,
): CategorySpendPoint[] {
  const monthOutflows = transactions.filter((t) => t.monthKey === monthKey && t.type === 'outflow');
  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey);

  const spentMap = new Map<ExpenseCategory, number>();
  const budgetMap = new Map<ExpenseCategory, number>();

  for (const b of monthBudgets) {
    budgetMap.set(b.category, b.limitAmount);
  }

  let totalSpent = 0;
  for (const tx of monthOutflows) {
    const cat = tx.category.trim() || 'Other';
    spentMap.set(cat, roundMoney((spentMap.get(cat) ?? 0) + tx.amount));
    totalSpent += tx.amount;
  }

  const activeCategories = Array.from(new Set([...spentMap.keys(), ...budgetMap.keys()]));

  return activeCategories
    .map((category) => {
      const spent = spentMap.get(category) ?? 0;
      const budget = budgetMap.get(category) ?? 0;
      const sharePct = totalSpent > 0 ? roundMoney((spent / totalSpent) * 100) : 0;
      return { category, spent, budget, sharePct };
    })
    .filter((item) => item.spent > 0 || item.budget > 0)
    .sort((a, b) => b.spent - a.spent);
}

export interface TransactionFilterOptions {
  search: string;
  type: 'all' | TransactionType;
  category: 'all' | TransactionCategory;
  paymentMethod?: 'all' | PaymentMethod;
  monthKey: 'all' | string;
}

export function filterTransactions(
  transactions: readonly Transaction[],
  options: TransactionFilterOptions,
): Transaction[] {
  const query = options.search.trim().toLowerCase();
  const paymentFilter = options.paymentMethod ?? 'all';
  return transactions
    .filter((tx) => {
      if (options.type !== 'all' && tx.type !== options.type) return false;
      if (options.category !== 'all' && tx.category !== options.category) return false;
      if (
        paymentFilter !== 'all' &&
        (tx.paymentMethod ?? '').toLowerCase() !== paymentFilter.toLowerCase()
      ) {
        return false;
      }
      if (options.monthKey !== 'all' && tx.monthKey !== options.monthKey) return false;
      if (query) {
        const haystack = `${tx.title} ${tx.category} ${tx.paymentMethod ?? ''} ${tx.note ?? ''} ${tx.date}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt ?? b.id).localeCompare(a.createdAt ?? a.id);
    });
}

export function computeSavingsTotals(goals: readonly SavingsGoal[]): {
  totalSaved: number;
  totalTarget: number;
  overallProgressPct: number;
} {
  const totalSaved = roundMoney(goals.reduce((sum, g) => sum + g.savedAmount, 0));
  const totalTarget = roundMoney(goals.reduce((sum, g) => sum + g.targetAmount, 0));
  const overallProgressPct = totalTarget > 0 ? roundMoney((totalSaved / totalTarget) * 100) : 0;
  return { totalSaved, totalTarget, overallProgressPct };
}

export interface ValidationResult<T> {
  valid: boolean;
  errors: Record<string, string>;
  sanitized?: T;
}

export interface TransactionInput {
  type: TransactionType;
  title: string;
  amount: number | string;
  category: TransactionCategory;
  paymentMethod?: PaymentMethod;
  date: string;
  note?: string;
  savingsGoalId?: string;
}

export function validateTransactionInput(input: TransactionInput): ValidationResult<{
  type: TransactionType;
  title: string;
  amount: number;
  category: TransactionCategory;
  paymentMethod?: PaymentMethod;
  date: string;
  monthKey: string;
  note?: string;
  savingsGoalId?: string;
}> {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const parsedAmount = typeof input.amount === 'number' ? input.amount : Number(input.amount);
  const note = input.note?.trim() ?? '';
  const normalizedPaymentMethod = input.paymentMethod
    ? normalizePaymentMethodName(input.paymentMethod)
    : '';

  if (!title) {
    errors.title = 'Enter a description or merchant name.';
  } else if (title.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the description under ${MAX_TITLE_LENGTH} characters.`;
  }

  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    errors.amount = 'Enter a positive amount greater than zero.';
  } else if (parsedAmount > MAX_AMOUNT) {
    errors.amount = 'Amount exceeds the maximum supported value.';
  }

  if (!['inflow', 'outflow', 'savings'].includes(input.type)) {
    errors.type = 'Choose a valid cashflow type.';
  }

  const normalizedCategory = normalizeCategoryName(input.category);

  if (!normalizedCategory) {
    errors.category = 'Choose a valid category.';
  } else if (normalizedCategory.length > MAX_CATEGORY_LENGTH) {
    errors.category = `Keep category names under ${MAX_CATEGORY_LENGTH} characters.`;
  }

  if (normalizedPaymentMethod.length > MAX_PAYMENT_METHOD_LENGTH) {
    errors.paymentMethod = `Keep payment method names under ${MAX_PAYMENT_METHOD_LENGTH} characters.`;
  }

  if (!DATE_REGEX.test(input.date)) {
    errors.date = 'Choose a valid date in YYYY-MM-DD format.';
  }

  if (note.length > MAX_NOTE_LENGTH) {
    errors.note = `Keep notes under ${MAX_NOTE_LENGTH} characters.`;
  }

  if (input.savingsGoalId && !VALID_ID_REGEX.test(input.savingsGoalId)) {
    errors.savingsGoalId = 'Selected savings goal reference is invalid.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      type: input.type,
      title,
      amount: roundMoney(parsedAmount),
      category: normalizedCategory,
      ...(normalizedPaymentMethod ? { paymentMethod: normalizedPaymentMethod } : {}),
      date: input.date,
      monthKey: toMonthKey(input.date),
      ...(note ? { note } : {}),
      ...(input.savingsGoalId ? { savingsGoalId: input.savingsGoalId } : {}),
    },
  };
}

export function validateBudgetInput(input: {
  category: ExpenseCategory;
  limitAmount: number | string;
  monthKey: string;
}): ValidationResult<{ category: ExpenseCategory; limitAmount: number; monthKey: string }> {
  const errors: Record<string, string> = {};
  const parsed = typeof input.limitAmount === 'number' ? input.limitAmount : Number(input.limitAmount);
  const normalizedCategory = normalizeCategoryName(input.category);

  if (!normalizedCategory) {
    errors.category = 'Choose a valid expense category.';
  } else if (normalizedCategory.length > MAX_CATEGORY_LENGTH) {
    errors.category = `Keep category names under ${MAX_CATEGORY_LENGTH} characters.`;
  }
  if (!Number.isFinite(parsed) || parsed <= 0) {
    errors.limitAmount = 'Enter a monthly budget limit greater than zero.';
  } else if (parsed > MAX_AMOUNT) {
    errors.limitAmount = 'Budget limit exceeds maximum allowed amount.';
  }
  if (!MONTH_KEY_REGEX.test(input.monthKey)) {
    errors.monthKey = 'Choose a valid month.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      category: normalizedCategory,
      limitAmount: roundMoney(parsed),
      monthKey: input.monthKey,
    },
  };
}

export function validateSavingsGoalInput(input: {
  name: string;
  targetAmount: number | string;
  savedAmount: number | string;
  targetDate: string;
}): ValidationResult<{
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string;
}> {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const target = typeof input.targetAmount === 'number' ? input.targetAmount : Number(input.targetAmount);
  const saved = typeof input.savedAmount === 'number' ? input.savedAmount : Number(input.savedAmount);

  if (!name) {
    errors.name = 'Enter a name for this savings goal.';
  } else if (name.length > MAX_GOAL_NAME_LENGTH) {
    errors.name = `Keep the goal name under ${MAX_GOAL_NAME_LENGTH} characters.`;
  }

  if (!Number.isFinite(target) || target <= 0) {
    errors.targetAmount = 'Enter a target amount greater than zero.';
  } else if (target > MAX_AMOUNT) {
    errors.targetAmount = 'Target amount exceeds maximum allowed value.';
  }

  if (!Number.isFinite(saved) || saved < 0) {
    errors.savedAmount = 'Current saved amount cannot be negative.';
  } else if (saved > MAX_AMOUNT) {
    errors.savedAmount = 'Saved amount exceeds maximum allowed value.';
  }

  if (!DATE_REGEX.test(input.targetDate)) {
    errors.targetDate = 'Choose a valid target date.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      name,
      targetAmount: roundMoney(target),
      savedAmount: roundMoney(saved),
      targetDate: input.targetDate,
    },
  };
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function normalizeCategoryName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function sanitizeCategoryList(list: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(list)) return [...fallback];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeCategoryName(item).slice(0, MAX_CATEGORY_LENGTH);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(normalized);
    if (clean.length >= MAX_CATEGORIES_PER_TYPE) break;
  }
  return clean.length > 0 ? clean : [...fallback];
}

export function normalizeCategoryCatalog(raw?: Partial<CategoryCatalog> | null): CategoryCatalog {
  return {
    outflow: sanitizeCategoryList(raw?.outflow, DEFAULT_CATEGORY_CATALOG.outflow),
    inflow: sanitizeCategoryList(raw?.inflow, DEFAULT_CATEGORY_CATALOG.inflow),
    savings: sanitizeCategoryList(raw?.savings, DEFAULT_CATEGORY_CATALOG.savings),
  };
}

export function addCategoryToCatalog(
  catalog: CategoryCatalog,
  type: TransactionType,
  rawName: string,
): { ok: boolean; catalog: CategoryCatalog; category?: string; error?: string } {
  const name = normalizeCategoryName(rawName);
  const current = catalog[type];

  if (!name) {
    return { ok: false, catalog, error: 'Enter a category name.' };
  }
  if (name.length > MAX_CATEGORY_LENGTH) {
    return {
      ok: false,
      catalog,
      error: `Keep category names under ${MAX_CATEGORY_LENGTH} characters.`,
    };
  }
  if (current.some((item) => item.toLowerCase() === name.toLowerCase())) {
    return { ok: false, catalog, error: 'That category already exists.' };
  }
  if (current.length >= MAX_CATEGORIES_PER_TYPE) {
    return {
      ok: false,
      catalog,
      error: `Maximum of ${MAX_CATEGORIES_PER_TYPE} categories per cashflow type reached.`,
    };
  }

  return {
    ok: true,
    category: name,
    catalog: {
      ...catalog,
      [type]: [...current, name],
    },
  };
}

export function removeCategoryFromCatalog(
  catalog: CategoryCatalog,
  type: TransactionType,
  categoryName: string,
): { ok: boolean; catalog: CategoryCatalog; error?: string } {
  const current = catalog[type];
  const exists = current.some((item) => item === categoryName);
  if (!exists) {
    return { ok: false, catalog, error: 'Category not found.' };
  }
  if (current.length <= 1) {
    return {
      ok: false,
      catalog,
      error: 'Keep at least one category for this cashflow type.',
    };
  }

  return {
    ok: true,
    catalog: {
      ...catalog,
      [type]: current.filter((item) => item !== categoryName),
    },
  };
}

export function getAllUniqueCategories(
  catalog: CategoryCatalog,
  transactions: readonly Transaction[] = [],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const pushUnique = (value: string) => {
    const clean = normalizeCategoryName(value);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const c of catalog.outflow) pushUnique(c);
  for (const c of catalog.inflow) pushUnique(c);
  for (const c of catalog.savings) pushUnique(c);
  for (const tx of transactions) pushUnique(tx.category);
  return result;
}

export function buildSafeBudgetDocId(monthKey: string, category: string): string {
  const monthPart = monthKey.replace(/[^0-9]/g, '').slice(0, 6);
  const slug = normalizeCategoryName(category)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  // Deterministic short hash prevents collisions between e.g. "Pet Care" and "Pet-Care" or non-ASCII names
  let hash = 2166136261;
  const canonical = normalizeCategoryName(category).toLowerCase();
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hashHex = (hash >>> 0).toString(36);
  return `budget_${monthPart}_${slug || 'custom'}_${hashHex}`.slice(0, 128);
}

export function normalizePaymentMethodName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function sanitizePaymentMethodList(list?: unknown): string[] {
  if (!Array.isArray(list)) return [...DEFAULT_PAYMENT_METHODS];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const normalized = normalizePaymentMethodName(item).slice(0, MAX_PAYMENT_METHOD_LENGTH);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(normalized);
    if (clean.length >= MAX_PAYMENT_METHODS) break;
  }
  return clean.length > 0 ? clean : [...DEFAULT_PAYMENT_METHODS];
}

export function addPaymentMethodToList(
  list: readonly string[],
  rawName: string,
): { ok: boolean; paymentMethods: string[]; paymentMethod?: string; error?: string } {
  const name = normalizePaymentMethodName(rawName);
  if (!name) {
    return { ok: false, paymentMethods: [...list], error: 'Enter a payment method name.' };
  }
  if (name.length > MAX_PAYMENT_METHOD_LENGTH) {
    return {
      ok: false,
      paymentMethods: [...list],
      error: `Keep payment method names under ${MAX_PAYMENT_METHOD_LENGTH} characters.`,
    };
  }
  if (list.some((item) => item.toLowerCase() === name.toLowerCase())) {
    return { ok: false, paymentMethods: [...list], error: 'That payment method already exists.' };
  }
  if (list.length >= MAX_PAYMENT_METHODS) {
    return {
      ok: false,
      paymentMethods: [...list],
      error: `Maximum of ${MAX_PAYMENT_METHODS} payment methods reached.`,
    };
  }
  return {
    ok: true,
    paymentMethod: name,
    paymentMethods: [...list, name],
  };
}

export function removePaymentMethodFromList(
  list: readonly string[],
  methodName: string,
): { ok: boolean; paymentMethods: string[]; error?: string } {
  const exists = list.some((item) => item === methodName);
  if (!exists) {
    return { ok: false, paymentMethods: [...list], error: 'Payment method not found.' };
  }
  if (list.length <= 1) {
    return {
      ok: false,
      paymentMethods: [...list],
      error: 'Keep at least one payment method.',
    };
  }
  return {
    ok: true,
    paymentMethods: list.filter((item) => item !== methodName),
  };
}

export function getAllUniquePaymentMethods(
  methods: readonly string[],
  transactions: readonly Transaction[] = [],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const pushUnique = (value?: string) => {
    if (!value) return;
    const clean = normalizePaymentMethodName(value);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const m of methods) pushUnique(m);
  for (const tx of transactions) pushUnique(tx.paymentMethod);
  return result;
}
