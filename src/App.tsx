import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  PieChart as PieChartIcon,
  PiggyBank,
  Plus,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { BudgetsView } from './components/BudgetsView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { ImportSheetModal } from './components/ImportSheetModal';
import { SavingsView } from './components/SavingsView';
import { TransactionModal } from './components/TransactionModal';
import { useFinanceStore } from './hooks/useFinanceStore';
import { ActiveTab, CURRENCIES, CurrencyCode, TransactionType } from './types/finance';
import {
  computeBudgetProgress,
  computeCategoryBreakdown,
  computeMonthlyCashflowTrend,
  computeMonthlySummary,
  filterTransactions,
  formatMonthLabel,
  getAllUniqueCategories,
  getAllUniquePaymentMethods,
  shiftMonthKey,
} from './utils/finance';
import { getCurrentMonthKey } from './utils/seedData';

const NAV_ITEMS: readonly {
  id: ActiveTab;
  label: string;
  pageTitle: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', pageTitle: 'Financial Dashboard', icon: LayoutDashboard },
  { id: 'history', label: 'History', pageTitle: 'Spending & Cashflow History', icon: ListOrdered },
  { id: 'budgets', label: 'Budgets', pageTitle: 'Monthly Budgeting', icon: PieChartIcon },
  { id: 'savings', label: 'Savings', pageTitle: 'Savings Tracker', icon: PiggyBank },
];

function ClearFlowLogo() {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="#0F5CA8" />
        <path
          d="M7 17.5C9.5 17.5 10.5 11.5 14 11.5C17.5 11.5 18 16 21 10.5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="21" cy="10.5" r="2.4" fill="#F472B6" />
      </svg>
      <span className="font-bold text-lg tracking-tight text-[#0B253A]" style={{ fontFamily: 'var(--font-display)' }}>
        ClearFlow
      </span>
    </span>
  );
}

function GoogleMark({ className = 'w-4 h-4 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.27a7.2 7.2 0 0 1 0-4.54V6.63H1.25a12 12 0 0 0 0 10.74l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.25 6.63l4 3.1c.95-2.85 3.61-4.97 6.75-4.97Z"
      />
    </svg>
  );
}

function UserAvatar({
  photoURL,
  displayName,
  email,
  size = 'md',
}: {
  photoURL?: string | null;
  displayName?: string | null;
  email?: string | null;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const label = displayName?.trim() || email?.trim() || 'User';
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);
  const dims = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-9 h-9 text-xs';

  if (photoURL && !imgFailed) {
    return (
      <img
        src={photoURL}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-full object-cover border border-[#DDE8F0] shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-full bg-[#E9F3FC] text-[#0F5CA8] font-bold inline-flex items-center justify-center shrink-0`}
    >
      {initials || 'U'}
    </span>
  );
}

export default function App() {
  const store = useFinanceStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('outflow');
  const [importOpen, setImportOpen] = useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);

  const openAddModal = (type: TransactionType = 'outflow') => {
    setModalInitialType(type);
    setModalOpen(true);
  };

  const handleShiftMonth = (delta: number) => {
    setSelectedMonth((prev) => shiftMonthKey(prev, delta));
  };

  const summary = useMemo(
    () => computeMonthlySummary(store.transactions, store.budgets, selectedMonth),
    [store.transactions, store.budgets, selectedMonth],
  );

  const trendData = useMemo(
    () => computeMonthlyCashflowTrend(store.transactions, selectedMonth, 6),
    [store.transactions, selectedMonth],
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(store.transactions, store.budgets, selectedMonth),
    [store.transactions, store.budgets, selectedMonth],
  );

  const budgetProgress = useMemo(
    () => computeBudgetProgress(store.transactions, store.budgets, selectedMonth),
    [store.transactions, store.budgets, selectedMonth],
  );

  const monthTransactions = useMemo(
    () =>
      filterTransactions(store.transactions, {
        search: '',
        type: 'all',
        category: 'all',
        monthKey: selectedMonth,
      }),
    [store.transactions, selectedMonth],
  );

  const allFilterCategories = useMemo(
    () => getAllUniqueCategories(store.categories, store.transactions),
    [store.categories, store.transactions],
  );

  const allFilterPaymentMethods = useMemo(
    () => getAllUniquePaymentMethods(store.paymentMethods, store.transactions),
    [store.paymentMethods, store.transactions],
  );

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const isEmptyWorkspace =
    store.transactions.length === 0 &&
    store.budgets.length === 0 &&
    store.savingsGoals.length === 0;

  return (
    <div className="min-h-screen bg-[#F6F9FC] text-[#0B253A] flex flex-col lg:flex-row">
      {/* Keyboard Accessibility Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#0F5CA8] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Live region for screen-reader status announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {store.announcement}
      </div>

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DDE8F0] z-30">
        <div className="h-16 px-6 flex items-center border-b border-[#EEF5FA]">
          <ClearFlowLogo />
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-4 py-5 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E9F3FC] text-[#0F5CA8]'
                    : 'text-[#3B556B] hover:bg-[#F6F9FC] hover:text-[#0B253A]'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden={true} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Currency & Cloud Sync Footer */}
        <div className="p-4 border-t border-[#EEF5FA] space-y-3">
          <div>
            <label htmlFor="desktop-currency" className="block text-xs font-medium text-[#5C768C] mb-1">
              Display currency
            </label>
            <select
              id="desktop-currency"
              value={store.preferences.currency}
              onChange={(e) => void store.updatePreferences({ currency: e.target.value as CurrencyCode })}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DDE8F0] bg-[#F6F9FC] text-xs font-semibold text-[#0B253A]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {store.isCloudMode && store.user ? (
            <div className="pt-2 border-t border-[#EEF5FA] space-y-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar
                  photoURL={store.user.photoURL}
                  displayName={store.user.displayName}
                  email={store.user.email}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B253A] truncate">
                    {store.user.displayName || 'Google Account'}
                  </p>
                  {store.user.email && (
                    <p className="text-[11px] text-[#5C768C] truncate">{store.user.email}</p>
                  )}
                  <p className="text-[11px] font-medium text-[#C23078] truncate">
                    Cloud sync active
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={store.authBusy}
                onClick={() => void store.signOutUser()}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#DDE8F0] text-xs font-semibold text-[#3B556B] hover:bg-[#F6F9FC] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={store.authBusy}
              onClick={() => void store.signInWithGoogle()}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBDCE8] bg-white text-xs font-semibold text-[#0B253A] hover:bg-[#F6F9FC] hover:border-[#0F5CA8] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <GoogleMark />
              <span>{store.authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Compact Sticky Mobile Top Bar (52px height) */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-[#DDE8F0] px-4 flex items-center justify-between gap-2 relative">
          <ClearFlowLogo />
          <div className="flex items-center gap-2 shrink-0">
            {store.isCloudMode && store.user ? (
              <button
                type="button"
                onClick={() => setMobileAccountOpen((open) => !open)}
                aria-expanded={mobileAccountOpen}
                aria-label="Google account and cloud sync"
                className="min-h-[40px] px-2 rounded-xl border border-[#DDE8F0] bg-white hover:bg-[#F6F9FC] inline-flex items-center gap-1.5 shrink-0"
              >
                <UserAvatar
                  photoURL={store.user.photoURL}
                  displayName={store.user.displayName}
                  email={store.user.email}
                  size="sm"
                />
              </button>
            ) : (
              <button
                type="button"
                disabled={store.authBusy}
                onClick={() => void store.signInWithGoogle()}
                aria-label="Sign in with Google"
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#CBDCE8] bg-white text-xs font-semibold text-[#0B253A] hover:bg-[#F6F9FC] disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <GoogleMark className="w-3.5 h-3.5 shrink-0" />
                <span>{store.authBusy ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openAddModal('outflow')}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0F5CA8] text-white text-xs font-semibold hover:bg-[#0B4B8A] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {mobileAccountOpen && store.isCloudMode && store.user && (
            <div className="absolute right-4 top-[56px] w-64 rounded-2xl bg-white border border-[#DDE8F0] shadow-lg p-3.5 space-y-3 z-40">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar
                  photoURL={store.user.photoURL}
                  displayName={store.user.displayName}
                  email={store.user.email}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B253A] truncate">
                    {store.user.displayName || 'Google Account'}
                  </p>
                  {store.user.email && (
                    <p className="text-[11px] text-[#5C768C] truncate">{store.user.email}</p>
                  )}
                  <p className="text-[11px] font-medium text-[#C23078]">Cloud sync active</p>
                </div>
              </div>
              <button
                type="button"
                disabled={store.authBusy}
                onClick={() => {
                  setMobileAccountOpen(false);
                  void store.signOutUser();
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#DDE8F0] text-xs font-semibold text-[#3B556B] hover:bg-[#F6F9FC] inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </header>

        {/* Desktop Clean Top Bar */}
        <header className="hidden lg:flex h-16 bg-white border-b border-[#DDE8F0] px-8 items-center justify-between gap-8 sticky top-0 z-20">
          <h1 className="text-xl font-bold text-[#0B253A] tracking-tight whitespace-nowrap shrink-0">
            {activeNavMeta.pageTitle}
          </h1>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBDCE8] bg-white text-[#0B253A] text-sm font-semibold hover:bg-[#EEF5FA] hover:border-[#0F5CA8] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4 text-[#0F5CA8]" aria-hidden="true" />
              <span>Import Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('outflow')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F5CA8] text-white text-sm font-semibold hover:bg-[#0B4B8A] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Transaction</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          id="main-content"
          className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10"
        >
          {/* Mobile Screen Title */}
          <div className="lg:hidden mb-4 flex items-center justify-between gap-3">
            <h1 className="text-xl font-bold text-[#0B253A] tracking-tight">
              {activeNavMeta.pageTitle}
            </h1>
            <select
              aria-label="Display currency"
              value={store.preferences.currency}
              onChange={(e) => void store.updatePreferences({ currency: e.target.value as CurrencyCode })}
              className="min-h-[40px] px-2.5 py-1 rounded-xl border border-[#DDE8F0] bg-white text-xs font-semibold text-[#0B253A]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>

          {store.errorMessage && (
            <div
              role="alert"
              className="mb-5 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] flex items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="font-semibold">{store.errorMessage}</p>
                {store.errorHint && (
                  <p className="text-xs text-[#7F1D1D] leading-relaxed">{store.errorHint}</p>
                )}
                {store.errorRetryable && !store.isCloudMode && (
                  <div className="pt-1.5">
                    <button
                      type="button"
                      disabled={store.authBusy}
                      onClick={() => void store.signInWithGoogle()}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#FECACA] text-xs font-semibold text-[#991B1B] hover:bg-[#FFF5F5] inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Try again
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={store.dismissError}
                aria-label="Dismiss error"
                className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-[#991B1B] hover:bg-[#FEE2E2] shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {store.loading ? (
            <div aria-label="Loading financial workspace" className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-32 rounded-2xl bg-white border border-[#DDE8F0] animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 rounded-2xl bg-white border border-[#DDE8F0] animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab !== 'dashboard' && (
                <div className="mb-5 flex items-center justify-between bg-white border border-[#DDE8F0] rounded-2xl px-4 py-3">
                  <span className="text-xs font-medium text-[#5C768C]">Reporting month</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleShiftMonth(-1)}
                      aria-label="Previous month"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#DDE8F0] text-[#0B253A] hover:bg-[#EEF5FA] transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <span className="text-sm font-bold text-[#0B253A] min-w-[126px] text-center">
                      {formatMonthLabel(selectedMonth, 'long')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleShiftMonth(1)}
                      aria-label="Next month"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#DDE8F0] text-[#0B253A] hover:bg-[#EEF5FA] transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'dashboard' && (
                <DashboardView
                  selectedMonth={selectedMonth}
                  currency={store.preferences.currency}
                  summary={summary}
                  trendData={trendData}
                  categoryBreakdown={categoryBreakdown}
                  recentTransactions={monthTransactions}
                  savingsGoals={store.savingsGoals}
                  monthlySavingsTarget={store.preferences.monthlySavingsTarget}
                  isCloudMode={store.isCloudMode}
                  isEmptyWorkspace={isEmptyWorkspace}
                  hasLocalDataToSync={store.hasLocalDataToSync}
                  onShiftMonth={handleShiftMonth}
                  onOpenAddModal={openAddModal}
                  onOpenImport={() => setImportOpen(true)}
                  onNavigateTab={setActiveTab}
                  onLoadStarterData={() => void store.loadStarterDataToCloud()}
                  onSyncLocalData={() => void store.syncLocalDataToCloud()}
                />
              )}

              {activeTab === 'history' && (
                <HistoryView
                  transactions={store.transactions}
                  categories={allFilterCategories}
                  paymentMethods={allFilterPaymentMethods}
                  selectedMonth={selectedMonth}
                  currency={store.preferences.currency}
                  onDeleteTransaction={store.deleteTransaction}
                  onOpenAddModal={openAddModal}
                  onOpenImport={() => setImportOpen(true)}
                />
              )}

              {activeTab === 'budgets' && (
                <BudgetsView
                  selectedMonth={selectedMonth}
                  currency={store.preferences.currency}
                  summary={summary}
                  budgetProgress={budgetProgress}
                  budgets={store.budgets}
                  expenseCategories={store.categories.outflow}
                  onAddExpenseCategory={(name) => store.addCategory('outflow', name)}
                  onRemoveExpenseCategory={(name) => store.removeCategory('outflow', name)}
                  onUpsertBudget={store.upsertBudget}
                  onDeleteBudget={store.deleteBudget}
                />
              )}

              {activeTab === 'savings' && (
                <SavingsView
                  selectedMonth={selectedMonth}
                  currency={store.preferences.currency}
                  goals={store.savingsGoals}
                  trendData={trendData}
                  monthlySavingsTarget={store.preferences.monthlySavingsTarget}
                  onAddGoal={store.addSavingsGoal}
                  onContributeGoal={store.contributeToSavingsGoal}
                  onDeleteGoal={store.deleteSavingsGoal}
                  onUpdateMonthlyTarget={(val) =>
                    store.updatePreferences({ monthlySavingsTarget: val })
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (60px height; total sticky 112px < 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe bg-white/95 backdrop-blur-md border-t border-[#DDE8F0] grid grid-cols-4 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#0F5CA8] font-semibold' : 'text-[#5C768C] font-medium'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden={true} />
              <span className="text-[11px] leading-tight whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add Transaction Modal / Mobile Bottom Sheet */}
      <TransactionModal
        isOpen={modalOpen}
        initialType={modalInitialType}
        defaultMonthKey={selectedMonth}
        currency={store.preferences.currency}
        savingsGoals={store.savingsGoals}
        categoryCatalog={store.categories}
        paymentMethods={store.paymentMethods}
        onAddCategory={store.addCategory}
        onRemoveCategory={store.removeCategory}
        onAddPaymentMethod={store.addPaymentMethod}
        onRemovePaymentMethod={store.removePaymentMethod}
        onClose={() => setModalOpen(false)}
        onSubmit={store.addTransaction}
      />

      {/* Import Excel / CSV Sheet Modal */}
      <ImportSheetModal
        isOpen={importOpen}
        currency={store.preferences.currency}
        existingTransactions={store.transactions}
        categoryCatalog={store.categories}
        paymentMethods={store.paymentMethods}
        onClose={() => setImportOpen(false)}
        onImport={store.importTransactionsBatch}
        onJumpToMonth={(monthKey) => setSelectedMonth(monthKey)}
      />
    </div>
  );
}
