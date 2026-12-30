import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  CategoryCatalog,
  CurrencyCode,
  SavingsGoal,
  TransactionCategory,
  TransactionType,
} from '../types/finance';
import { MAX_NOTE_LENGTH, MAX_TITLE_LENGTH, TransactionInput } from '../utils/finance';
import { getTodayDateString } from '../utils/seedData';
import { CategorySelect } from './CategorySelect';
import { PaymentMethodSelect } from './PaymentMethodSelect';

interface TransactionModalProps {
  isOpen: boolean;
  initialType?: TransactionType;
  defaultMonthKey: string;
  currency: CurrencyCode;
  savingsGoals: readonly SavingsGoal[];
  categoryCatalog: CategoryCatalog;
  paymentMethods: readonly string[];
  onAddCategory: (
    type: TransactionType,
    name: string,
  ) => Promise<{ ok: boolean; category?: string; error?: string }>;
  onRemoveCategory: (
    type: TransactionType,
    name: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddPaymentMethod: (
    name: string,
  ) => Promise<{ ok: boolean; paymentMethod?: string; error?: string }>;
  onRemovePaymentMethod: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onSubmit: (input: TransactionInput) => Promise<{ ok: boolean; errors?: Record<string, string> }>;
}

const TYPE_OPTIONS: readonly { value: TransactionType; label: string; hint: string }[] = [
  { value: 'outflow', label: 'Expense', hint: 'Money spent' },
  { value: 'inflow', label: 'Income', hint: 'Money received' },
  { value: 'savings', label: 'Savings', hint: 'Money set aside' },
];

export function TransactionModal({
  isOpen,
  initialType = 'outflow',
  defaultMonthKey,
  currency,
  savingsGoals,
  categoryCatalog,
  paymentMethods,
  onAddCategory,
  onRemoveCategory,
  onAddPaymentMethod,
  onRemovePaymentMethod,
  onClose,
  onSubmit,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(initialType);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<TransactionCategory>(
    categoryCatalog[initialType][0] ?? 'Other',
  );
  const [paymentMethod, setPaymentMethod] = useState<string>(paymentMethods[0] ?? 'Cash');
  const [date, setDate] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [savingsGoalId, setSavingsGoalId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setType(initialType);
    setTitle('');
    setAmount('');
    setCategory(categoryCatalog[initialType][0] ?? 'Other');
    setPaymentMethod(paymentMethods[0] ?? 'Cash');
    const today = getTodayDateString();
    setDate(today.startsWith(defaultMonthKey) ? today : `${defaultMonthKey}-15`);
    setNote('');
    setSavingsGoalId('');
    setErrors({});
  }, [isOpen, initialType, defaultMonthKey]);

  const availableCategories = categoryCatalog[type];

  useEffect(() => {
    if (!isOpen) return;
    if (availableCategories.length > 0 && !availableCategories.includes(category)) {
      setCategory(availableCategories[0]);
    }
  }, [isOpen, availableCategories, category]);

  useEffect(() => {
    if (!isOpen) return;
    if (paymentMethods.length > 0 && !paymentMethods.includes(paymentMethod)) {
      setPaymentMethod(paymentMethods[0]);
    }
  }, [isOpen, paymentMethods, paymentMethod]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextCats = categoryCatalog[nextType];
    if (!nextCats.includes(category)) {
      setCategory(nextCats[0] ?? 'Other');
    }
    if (nextType !== 'savings') {
      setSavingsGoalId('');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await onSubmit({
        type,
        title,
        amount,
        category,
        paymentMethod: type === 'outflow' ? paymentMethod : undefined,
        date,
        note,
        savingsGoalId: type === 'savings' && savingsGoalId ? savingsGoalId : undefined,
      });
      if (!res.ok) {
        setErrors(res.errors ?? { form: 'Please check the highlighted fields.' });
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B253A]/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE8F0] shadow-xl max-h-[92vh] overflow-y-auto"
      >
        <div className="sm:hidden w-10 h-1.5 bg-[#CBDCE8] rounded-full mx-auto mt-3" aria-hidden="true" />
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-[#E6EFF5]">
          <div>
            <h2 id="tx-modal-title" className="text-lg font-bold text-[#0B253A]">
              Record Transaction
            </h2>
            <p className="text-xs text-[#5C768C] mt-0.5">
              Log an expense, income inflow, or savings allocation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#3B556B] hover:bg-[#EEF5FA] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} noValidate className="p-5 sm:p-6 space-y-4">
          {/* Cashflow Type Segmented Control */}
          <fieldset>
            <legend className="text-xs font-semibold text-[#3B556B] mb-2">Cashflow type</legend>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EEF5FA] rounded-xl">
              {TYPE_OPTIONS.map((opt) => {
                const active = type === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleTypeChange(opt.value)}
                    aria-pressed={active}
                    className={`min-h-[44px] px-2 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? opt.value === 'savings'
                          ? 'bg-[#F7D7E3] text-[#5C203B] shadow-sm border border-[#E5ACC2]'
                          : 'bg-[#0F5CA8] text-white shadow-sm'
                        : 'text-[#3B556B] hover:text-[#0B253A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Description */}
          <div>
            <label htmlFor="tx-title" className="block text-sm font-medium text-[#0B253A] mb-1.5">
              Description or merchant
            </label>
            <input
              id="tx-title"
              type="text"
              maxLength={MAX_TITLE_LENGTH}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
              }}
              placeholder={
                type === 'inflow'
                  ? 'e.g., Monthly Payroll Deposit'
                  : type === 'savings'
                    ? 'e.g., Emergency Fund Transfer'
                    : 'e.g., Greenleaf Fresh Market'
              }
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? 'tx-title-error' : undefined}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] placeholder:text-[#7D95A8] focus:border-[#0F5CA8]"
            />
            {errors.title && (
              <p id="tx-title-error" role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                {errors.title}
              </p>
            )}
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-amount" className="block text-sm font-medium text-[#0B253A] mb-1.5">
                Amount ({currency})
              </label>
              <input
                id="tx-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                }}
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'tx-amount-error' : undefined}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm font-mono tabular-nums text-[#0B253A] placeholder:text-[#7D95A8] focus:border-[#0F5CA8]"
              />
              {errors.amount && (
                <p id="tx-amount-error" role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                  {errors.amount}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-sm font-medium text-[#0B253A] mb-1.5">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
                }}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={errors.date ? 'tx-date-error' : undefined}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm font-mono tabular-nums text-[#0B253A] focus:border-[#0F5CA8]"
              />
              {errors.date && (
                <p id="tx-date-error" role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                  {errors.date}
                </p>
              )}
            </div>
          </div>

          {/* Category */}
          <div>
            <label htmlFor="tx-category" className="block text-sm font-medium text-[#0B253A] mb-1.5">
              Category
            </label>
            <CategorySelect
              id="tx-category"
              cashflowType={type}
              categories={availableCategories}
              value={category}
              onChange={(nextCat) => {
                setCategory(nextCat);
                if (errors.category) setErrors((prev) => ({ ...prev, category: '' }));
              }}
              onAddCategory={(name) => onAddCategory(type, name)}
              onRemoveCategory={(name) => onRemoveCategory(type, name)}
              accent={type === 'savings' ? 'pink' : 'blue'}
            />
            {errors.category && (
              <p role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                {errors.category}
              </p>
            )}
          </div>

          {/* Mode of Payment (Expenses) */}
          {type === 'outflow' && (
            <div>
              <label
                htmlFor="tx-payment-method"
                className="block text-sm font-medium text-[#0B253A] mb-1.5"
              >
                Payment method
              </label>
              <PaymentMethodSelect
                id="tx-payment-method"
                paymentMethods={paymentMethods}
                value={paymentMethod}
                onChange={(nextMethod) => {
                  setPaymentMethod(nextMethod);
                  if (errors.paymentMethod) {
                    setErrors((prev) => ({ ...prev, paymentMethod: '' }));
                  }
                }}
                onAddPaymentMethod={onAddPaymentMethod}
                onRemovePaymentMethod={onRemovePaymentMethod}
              />
              {errors.paymentMethod && (
                <p role="alert" className="text-xs font-medium text-[#C81E1E] mt-1">
                  {errors.paymentMethod}
                </p>
              )}
            </div>
          )}

          {/* Optional Savings Goal Link */}
          {type === 'savings' && savingsGoals.length > 0 && (
            <div>
              <label htmlFor="tx-goal" className="block text-sm font-medium text-[#0B253A] mb-1.5">
                Link to savings goal (optional)
              </label>
              <select
                id="tx-goal"
                value={savingsGoalId}
                onChange={(e) => setSavingsGoalId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] focus:border-[#0F5CA8]"
              >
                <option value="">General savings</option>
                {savingsGoals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Note */}
          <div>
            <label htmlFor="tx-note" className="block text-sm font-medium text-[#0B253A] mb-1.5">
              Note (optional)
            </label>
            <input
              id="tx-note"
              type="text"
              maxLength={MAX_NOTE_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add any details for your spending history"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] placeholder:text-[#7D95A8] focus:border-[#0F5CA8]"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBDCE8] text-sm font-semibold text-[#3B556B] hover:bg-[#EEF5FA] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                type === 'savings'
                  ? 'bg-[#F7D7E3] border border-[#E5ACC2] text-[#5C203B] hover:bg-[#F0C0D3]'
                  : 'bg-[#0F5CA8] text-white hover:bg-[#0B4B8A]'
              }`}
            >
              {submitting ? 'Saving...' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
