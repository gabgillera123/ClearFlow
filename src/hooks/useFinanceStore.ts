import { useCallback, useEffect, useRef, useState } from 'react';
import {
  browserPopupRedirectResolver,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  CategoryCatalog,
  CurrencyCode,
  DEFAULT_CATEGORY_CATALOG,
  DEFAULT_PAYMENT_METHODS,
  ExpenseCategory,
  MonthlyBudget,
  SavingsGoal,
  Transaction,
  TransactionType,
  UserPreferences,
} from '../types/finance';
import {
  addCategoryToCatalog,
  addPaymentMethodToList,
  buildSafeBudgetDocId,
  generateSafeId,
  normalizeCategoryCatalog,
  removeCategoryFromCatalog,
  removePaymentMethodFromList,
  roundMoney,
  sanitizePaymentMethodList,
  TransactionInput,
  validateBudgetInput,
  validateSavingsGoalInput,
  validateTransactionInput,
} from '../utils/finance';
import { resolveGoogleAuthError } from '../utils/authErrors';
import {
  createSeedDataset,
  getCurrentMonthKey,
  getTodayDateString,
  LocalFinanceDataset,
} from '../utils/seedData';

const LOCAL_STORAGE_KEY = 'clearflow_workspace_v1';

function loadLocalDataset(): LocalFinanceDataset {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalFinanceDataset>;
      if (
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.budgets) &&
        Array.isArray(parsed.savingsGoals)
      ) {
        return {
          transactions: parsed.transactions,
          budgets: parsed.budgets,
          savingsGoals: parsed.savingsGoals,
          preferences: {
            currency: parsed.preferences?.currency ?? 'USD',
            monthlySavingsTarget: parsed.preferences?.monthlySavingsTarget ?? 1500,
            categories: normalizeCategoryCatalog(parsed.preferences?.categories),
            paymentMethods: sanitizePaymentMethodList(parsed.preferences?.paymentMethods),
          },
        };
      }
    }
  } catch {
    // Fall back to fresh deterministic seed dataset
  }
  return createSeedDataset('local-user');
}

function saveLocalDataset(dataset: LocalFinanceDataset) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(dataset));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

function timestampToIso(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return undefined;
}

export function useFinanceStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(false);
  const [fatalFirestoreError, setFatalFirestoreError] = useState<Error | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');
  const authInFlightRef = useRef(false);

  const [localData, setLocalData] = useState<LocalFinanceDataset>(() => loadLocalDataset());

  const [cloudTransactions, setCloudTransactions] = useState<Transaction[]>([]);
  const [cloudBudgets, setCloudBudgets] = useState<MonthlyBudget[]>([]);
  const [cloudGoals, setCloudGoals] = useState<SavingsGoal[]>([]);
  const [cloudPreferences, setCloudPreferences] = useState<UserPreferences>({
    currency: 'USD',
    monthlySavingsTarget: 1500,
    categories: DEFAULT_CATEGORY_CATALOG,
    paymentMethods: [...DEFAULT_PAYMENT_METHODS],
  });

  if (fatalFirestoreError) {
    throw fatalFirestoreError;
  }

  const isCloudMode = Boolean(authReady && user);

  const announce = useCallback((msg: string) => {
    setAnnouncement('');
    window.setTimeout(() => setAnnouncement(msg), 20);
  }, []);

  const dismissError = useCallback(() => {
    setErrorMessage(null);
    setErrorHint(null);
    setErrorRetryable(false);
  }, []);

  const reportFirestoreError = useCallback(
    (err: unknown, operationType: OperationType, path: string | null) => {
      try {
        handleFirestoreError(err, operationType, path);
      } catch (structuredErr) {
        setLoadingCloud(false);
        setFatalFirestoreError(
          structuredErr instanceof Error ? structuredErr : new Error(String(structuredErr)),
        );
      }
    },
    [],
  );

  // Persist local mode edits
  useEffect(() => {
    saveLocalDataset(localData);
  }, [localData]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfileReady(false);
        setLoadingCloud(false);
        setCloudTransactions([]);
        setCloudBudgets([]);
        setCloudGoals([]);
      }
    });
    return unsub;
  }, []);

  // Ensure /users/{uid} profile doc exists before reading/writing subcollections
  const currentUid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !currentUid) return;

    let cancelled = false;
    setLoadingCloud(true);
    setErrorMessage(null);
    setErrorHint(null);
    setErrorRetryable(false);

    async function ensureUserProfile(activeUid: string) {
      const profilePath = `users/${activeUid}`;
      const profileRef = doc(db, 'users', activeUid);
      try {
        const activeUser = auth.currentUser;
        if (activeUser && activeUser.uid === activeUid) {
          await activeUser.getIdToken();
        }
        const snap = await getDoc(profileRef);
        if (!snap.exists()) {
          const trimmedName = activeUser?.displayName?.trim() || '';
          const trimmedEmail = activeUser?.email?.trim() || '';
          const fallbackName = trimmedEmail.includes('@')
            ? trimmedEmail.split('@')[0].trim()
            : 'ClearFlow Member';
          const safeDisplayName = (trimmedName || fallbackName || 'ClearFlow Member').slice(0, 100);
          const safeEmail = (
            trimmedEmail.length >= 3 ? trimmedEmail : 'member@clearflow.local'
          ).slice(0, 200);

          await setDoc(profileRef, {
            uid: activeUid,
            displayName: safeDisplayName,
            email: safeEmail,
            currency: 'USD',
            monthlySavingsTarget: 1500,
            categories: DEFAULT_CATEGORY_CATALOG,
            paymentMethods: [...DEFAULT_PAYMENT_METHODS],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setCloudPreferences({
              currency: 'USD',
              monthlySavingsTarget: 1500,
              categories: DEFAULT_CATEGORY_CATALOG,
              paymentMethods: [...DEFAULT_PAYMENT_METHODS],
            });
          }
        } else {
          const data = snap.data();
          if (!cancelled) {
            setCloudPreferences({
              currency: (data.currency as CurrencyCode) || 'USD',
              monthlySavingsTarget:
                typeof data.monthlySavingsTarget === 'number' ? data.monthlySavingsTarget : 1500,
              categories: normalizeCategoryCatalog(data.categories as Partial<CategoryCatalog> | undefined),
              paymentMethods: sanitizePaymentMethodList(data.paymentMethods),
            });
          }
        }
        if (!cancelled) {
          setProfileReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          reportFirestoreError(err, OperationType.WRITE, profilePath);
        }
      }
    }

    void ensureUserProfile(currentUid);
    return () => {
      cancelled = true;
    };
  }, [authReady, currentUid, reportFirestoreError]);

  // Attach bounded, owner-scoped Firestore listeners only when authenticated & profile is ready
  useEffect(() => {
    const uid = currentUid;
    if (!authReady || !uid || !profileReady) return;

    let txLoaded = false;
    let budgetLoaded = false;
    let goalLoaded = false;

    const markReady = () => {
      if (txLoaded && budgetLoaded && goalLoaded) {
        setLoadingCloud(false);
      }
    };

    const txPath = `users/${uid}/transactions`;
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('userId', '==', uid),
      limit(250),
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snapshot) => {
        const rows: Transaction[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            type: data.type,
            title: data.title,
            amount: data.amount,
            category: data.category,
            ...(data.paymentMethod ? { paymentMethod: data.paymentMethod } : {}),
            date: data.date,
            monthKey: data.monthKey,
            ...(data.note ? { note: data.note } : {}),
            ...(data.savingsGoalId ? { savingsGoalId: data.savingsGoalId } : {}),
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        setCloudTransactions(rows);
        txLoaded = true;
        markReady();
      },
      (err) => reportFirestoreError(err, OperationType.LIST, txPath),
    );

    const budgetPath = `users/${uid}/budgets`;
    const budgetQuery = query(
      collection(db, 'users', uid, 'budgets'),
      where('userId', '==', uid),
      limit(100),
    );
    const unsubBudgets = onSnapshot(
      budgetQuery,
      (snapshot) => {
        const rows: MonthlyBudget[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            monthKey: data.monthKey,
            category: data.category,
            limitAmount: data.limitAmount,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        setCloudBudgets(rows);
        budgetLoaded = true;
        markReady();
      },
      (err) => reportFirestoreError(err, OperationType.LIST, budgetPath),
    );

    const goalPath = `users/${uid}/savingsGoals`;
    const goalQuery = query(
      collection(db, 'users', uid, 'savingsGoals'),
      where('userId', '==', uid),
      limit(50),
    );
    const unsubGoals = onSnapshot(
      goalQuery,
      (snapshot) => {
        const rows: SavingsGoal[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            name: data.name,
            targetAmount: data.targetAmount,
            savedAmount: data.savedAmount,
            targetDate: data.targetDate,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        setCloudGoals(rows);
        goalLoaded = true;
        markReady();
      },
      (err) => reportFirestoreError(err, OperationType.LIST, goalPath),
    );

    return () => {
      unsubTx();
      unsubBudgets();
      unsubGoals();
    };
  }, [authReady, currentUid, profileReady, reportFirestoreError]);

  const signInWithGoogle = useCallback(async () => {
    if (authInFlightRef.current) return;
    authInFlightRef.current = true;
    setAuthBusy(true);
    setErrorMessage(null);
    setErrorHint(null);
    setErrorRetryable(false);
    try {
      const credential = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      await credential.user.getIdToken();
      announce(
        `Signed in with Google${credential.user.displayName ? ` as ${credential.user.displayName}` : ''}. Cloud sync is active.`,
      );
    } catch (err) {
      const resolved = resolveGoogleAuthError(err, window.location.hostname);
      if (!resolved.silent) {
        console.error('Google Sign-In Error:', resolved.code, err);
        setErrorMessage(resolved.message);
        setErrorHint(resolved.hint ?? null);
        setErrorRetryable(resolved.retryable);
      }
    } finally {
      authInFlightRef.current = false;
      setAuthBusy(false);
    }
  }, [announce]);

  const signOutUser = useCallback(async () => {
    if (authInFlightRef.current) return;
    authInFlightRef.current = true;
    setAuthBusy(true);
    setErrorMessage(null);
    setErrorHint(null);
    setErrorRetryable(false);
    try {
      await signOut(auth);
      announce('Signed out. Switched back to local workspace.');
    } catch (err) {
      console.error('Sign-Out Error:', err);
      setErrorMessage('Could not sign out right now. Please try again.');
      setErrorRetryable(false);
    } finally {
      authInFlightRef.current = false;
      setAuthBusy(false);
    }
  }, [announce]);

  const addTransaction = useCallback(
    async (input: TransactionInput): Promise<{ ok: boolean; errors?: Record<string, string> }> => {
      const check = validateTransactionInput(input);
      if (!check.valid || !check.sanitized) {
        return { ok: false, errors: check.errors };
      }

      const clean = check.sanitized;
      const newId = generateSafeId('tx');

      if (!isCloudMode || !user) {
        const nowIso = new Date().toISOString();
        const tx: Transaction = {
          id: newId,
          userId: 'local-user',
          ...clean,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLocalData((prev) => {
          const nextGoals = clean.savingsGoalId
            ? prev.savingsGoals.map((g) =>
                g.id === clean.savingsGoalId
                  ? { ...g, savedAmount: roundMoney(g.savedAmount + clean.amount), updatedAt: nowIso }
                  : g,
              )
            : prev.savingsGoals;
          return {
            ...prev,
            transactions: [tx, ...prev.transactions],
            savingsGoals: nextGoals,
          };
        });
        announce(`Saved ${clean.title}.`);
        return { ok: true };
      }

      const uid = user.uid;
      const txPath = `users/${uid}/transactions/${newId}`;
      try {
        const batch = writeBatch(db);
        const txRef = doc(db, 'users', uid, 'transactions', newId);
        batch.set(txRef, {
          userId: uid,
          type: clean.type,
          title: clean.title,
          amount: clean.amount,
          category: clean.category,
          ...(clean.paymentMethod ? { paymentMethod: clean.paymentMethod } : {}),
          date: clean.date,
          monthKey: clean.monthKey,
          ...(clean.note ? { note: clean.note } : {}),
          ...(clean.savingsGoalId ? { savingsGoalId: clean.savingsGoalId } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (clean.type === 'savings' && clean.savingsGoalId) {
          const targetGoal = cloudGoals.find((g) => g.id === clean.savingsGoalId);
          if (targetGoal) {
            const goalRef = doc(db, 'users', uid, 'savingsGoals', clean.savingsGoalId);
            batch.update(goalRef, {
              savedAmount: roundMoney(targetGoal.savedAmount + clean.amount),
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
        announce(`Saved ${clean.title} to cloud.`);
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, txPath);
      }
    },
    [isCloudMode, user, cloudGoals, announce],
  );

  const deleteTransaction = useCallback(
    async (tx: Transaction) => {
      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((item) => item.id !== tx.id),
        }));
        announce(`Deleted ${tx.title}.`);
        return;
      }

      const path = `users/${user.uid}/transactions/${tx.id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'transactions', tx.id));
        announce(`Deleted ${tx.title}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, announce],
  );

  const upsertBudget = useCallback(
    async (input: {
      category: ExpenseCategory;
      limitAmount: number | string;
      monthKey: string;
    }): Promise<{ ok: boolean; errors?: Record<string, string> }> => {
      const check = validateBudgetInput(input);
      if (!check.valid || !check.sanitized) {
        return { ok: false, errors: check.errors };
      }
      const clean = check.sanitized;
      const activeBudgets = isCloudMode ? cloudBudgets : localData.budgets;
      const existing = activeBudgets.find(
        (b) => b.monthKey === clean.monthKey && b.category === clean.category,
      );

      if (!isCloudMode || !user) {
        const nowIso = new Date().toISOString();
        setLocalData((prev) => {
          if (existing) {
            return {
              ...prev,
              budgets: prev.budgets.map((b) =>
                b.id === existing.id ? { ...b, limitAmount: clean.limitAmount, updatedAt: nowIso } : b,
              ),
            };
          }
          const created: MonthlyBudget = {
            id: generateSafeId('budget'),
            userId: 'local-user',
            monthKey: clean.monthKey,
            category: clean.category,
            limitAmount: clean.limitAmount,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          return { ...prev, budgets: [...prev.budgets, created] };
        });
        announce(`Updated ${clean.category} budget.`);
        return { ok: true };
      }

      const uid = user.uid;
      if (existing) {
        const path = `users/${uid}/budgets/${existing.id}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'budgets', existing.id), {
            limitAmount: clean.limitAmount,
            updatedAt: serverTimestamp(),
          });
          announce(`Updated ${clean.category} budget.`);
          return { ok: true };
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const budgetId = buildSafeBudgetDocId(clean.monthKey, clean.category);
        const path = `users/${uid}/budgets/${budgetId}`;
        try {
          await setDoc(doc(db, 'users', uid, 'budgets', budgetId), {
            userId: uid,
            monthKey: clean.monthKey,
            category: clean.category,
            limitAmount: clean.limitAmount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          announce(`Created ${clean.category} budget.`);
          return { ok: true };
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [isCloudMode, user, cloudBudgets, localData.budgets, announce],
  );

  const deleteBudget = useCallback(
    async (budget: MonthlyBudget) => {
      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          budgets: prev.budgets.filter((b) => b.id !== budget.id),
        }));
        announce(`Removed ${budget.category} budget.`);
        return;
      }

      const path = `users/${user.uid}/budgets/${budget.id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'budgets', budget.id));
        announce(`Removed ${budget.category} budget.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, announce],
  );

  const addSavingsGoal = useCallback(
    async (input: {
      name: string;
      targetAmount: number | string;
      savedAmount: number | string;
      targetDate: string;
    }): Promise<{ ok: boolean; errors?: Record<string, string> }> => {
      const check = validateSavingsGoalInput(input);
      if (!check.valid || !check.sanitized) {
        return { ok: false, errors: check.errors };
      }
      const clean = check.sanitized;
      const goalId = generateSafeId('goal');

      if (!isCloudMode || !user) {
        const nowIso = new Date().toISOString();
        const created: SavingsGoal = {
          id: goalId,
          userId: 'local-user',
          ...clean,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLocalData((prev) => ({
          ...prev,
          savingsGoals: [...prev.savingsGoals, created],
        }));
        announce(`Created savings goal ${clean.name}.`);
        return { ok: true };
      }

      const uid = user.uid;
      const path = `users/${uid}/savingsGoals/${goalId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'savingsGoals', goalId), {
          userId: uid,
          name: clean.name,
          targetAmount: clean.targetAmount,
          savedAmount: clean.savedAmount,
          targetDate: clean.targetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        announce(`Created savings goal ${clean.name}.`);
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [isCloudMode, user, announce],
  );

  const contributeToSavingsGoal = useCallback(
    async (goal: SavingsGoal, amount: number, activeMonthKey?: string) => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      const rounded = roundMoney(amount);
      const today = getTodayDateString();
      const dateToUse =
        activeMonthKey && activeMonthKey !== getCurrentMonthKey() ? `${activeMonthKey}-15` : today;
      const monthKey = dateToUse.slice(0, 7);

      if (!isCloudMode || !user) {
        const nowIso = new Date().toISOString();
        const tx: Transaction = {
          id: generateSafeId('tx'),
          userId: 'local-user',
          type: 'savings',
          title: `Contribution to ${goal.name}`,
          amount: rounded,
          category: 'Savings Transfer',
          date: dateToUse,
          monthKey,
          savingsGoalId: goal.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLocalData((prev) => ({
          ...prev,
          transactions: [tx, ...prev.transactions],
          savingsGoals: prev.savingsGoals.map((g) =>
            g.id === goal.id
              ? { ...g, savedAmount: roundMoney(g.savedAmount + rounded), updatedAt: nowIso }
              : g,
          ),
        }));
        announce(`Added contribution to ${goal.name}.`);
        return;
      }

      const uid = user.uid;
      const txId = generateSafeId('tx');
      const goalPath = `users/${uid}/savingsGoals/${goal.id}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'savingsGoals', goal.id), {
          savedAmount: roundMoney(goal.savedAmount + rounded),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          type: 'savings',
          title: `Contribution to ${goal.name}`.slice(0, 120),
          amount: rounded,
          category: 'Savings Transfer',
          date: dateToUse,
          monthKey,
          savingsGoalId: goal.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        announce(`Added contribution to ${goal.name}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, goalPath);
      }
    },
    [isCloudMode, user, announce],
  );

  const deleteSavingsGoal = useCallback(
    async (goal: SavingsGoal) => {
      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          savingsGoals: prev.savingsGoals.filter((g) => g.id !== goal.id),
        }));
        announce(`Deleted savings goal ${goal.name}.`);
        return;
      }

      const path = `users/${user.uid}/savingsGoals/${goal.id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savingsGoals', goal.id));
        announce(`Deleted savings goal ${goal.name}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, announce],
  );

  const updatePreferences = useCallback(
    async (next: Partial<UserPreferences>) => {
      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, ...next },
        }));
        announce('Updated preferences.');
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (next.currency) payload.currency = next.currency;
      if (typeof next.monthlySavingsTarget === 'number' && next.monthlySavingsTarget >= 0) {
        payload.monthlySavingsTarget = roundMoney(next.monthlySavingsTarget);
      }
      if (next.categories) {
        payload.categories = normalizeCategoryCatalog(next.categories);
      }
      try {
        await updateDoc(doc(db, 'users', uid), payload);
        setCloudPreferences((prev) => ({ ...prev, ...next }));
        announce('Updated preferences.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, announce],
  );

  const activeCategories = normalizeCategoryCatalog(
    isCloudMode ? cloudPreferences.categories : localData.preferences.categories,
  );

  const addCategory = useCallback(
    async (
      type: TransactionType,
      name: string,
    ): Promise<{ ok: boolean; category?: string; error?: string }> => {
      const result = addCategoryToCatalog(activeCategories, type, name);
      if (!result.ok || !result.category) {
        return { ok: false, error: result.error };
      }

      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            categories: result.catalog,
          },
        }));
        announce(`Added ${result.category} category.`);
        return { ok: true, category: result.category };
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          categories: result.catalog,
          updatedAt: serverTimestamp(),
        });
        setCloudPreferences((prev) => ({ ...prev, categories: result.catalog }));
        announce(`Added ${result.category} category.`);
        return { ok: true, category: result.category };
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, path);
        return { ok: false, error: 'Could not save category to cloud.' };
      }
    },
    [activeCategories, isCloudMode, user, announce, reportFirestoreError],
  );

  const removeCategory = useCallback(
    async (
      type: TransactionType,
      name: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const result = removeCategoryFromCatalog(activeCategories, type, name);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }

      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            categories: result.catalog,
          },
        }));
        announce(`Removed ${name} category.`);
        return { ok: true };
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          categories: result.catalog,
          updatedAt: serverTimestamp(),
        });
        setCloudPreferences((prev) => ({ ...prev, categories: result.catalog }));
        announce(`Removed ${name} category.`);
        return { ok: true };
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, path);
        return { ok: false, error: 'Could not remove category in cloud.' };
      }
    },
    [activeCategories, isCloudMode, user, announce, reportFirestoreError],
  );

  const activePaymentMethods = sanitizePaymentMethodList(
    isCloudMode ? cloudPreferences.paymentMethods : localData.preferences.paymentMethods,
  );

  const addPaymentMethod = useCallback(
    async (
      name: string,
    ): Promise<{ ok: boolean; paymentMethod?: string; error?: string }> => {
      const result = addPaymentMethodToList(activePaymentMethods, name);
      if (!result.ok || !result.paymentMethod) {
        return { ok: false, error: result.error };
      }

      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            paymentMethods: result.paymentMethods,
          },
        }));
        announce(`Added ${result.paymentMethod} payment method.`);
        return { ok: true, paymentMethod: result.paymentMethod };
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          paymentMethods: result.paymentMethods,
          updatedAt: serverTimestamp(),
        });
        setCloudPreferences((prev) => ({ ...prev, paymentMethods: result.paymentMethods }));
        announce(`Added ${result.paymentMethod} payment method.`);
        return { ok: true, paymentMethod: result.paymentMethod };
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, path);
        return { ok: false, error: 'Could not save payment method to cloud.' };
      }
    },
    [activePaymentMethods, isCloudMode, user, announce, reportFirestoreError],
  );

  const removePaymentMethod = useCallback(
    async (name: string): Promise<{ ok: boolean; error?: string }> => {
      const result = removePaymentMethodFromList(activePaymentMethods, name);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }

      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            paymentMethods: result.paymentMethods,
          },
        }));
        announce(`Removed ${name} payment method.`);
        return { ok: true };
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          paymentMethods: result.paymentMethods,
          updatedAt: serverTimestamp(),
        });
        setCloudPreferences((prev) => ({ ...prev, paymentMethods: result.paymentMethods }));
        announce(`Removed ${name} payment method.`);
        return { ok: true };
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, path);
        return { ok: false, error: 'Could not remove payment method in cloud.' };
      }
    },
    [activePaymentMethods, isCloudMode, user, announce, reportFirestoreError],
  );

  const importTransactionsBatch = useCallback(
    async ({
      rows,
      addNewCategories,
    }: {
      rows: TransactionInput[];
      addNewCategories: boolean;
    }): Promise<{
      ok: boolean;
      importedCount: number;
      newCategoriesAdded: number;
      latestMonthKey?: string;
      error?: string;
    }> => {
      const validated: Array<{
        type: TransactionType;
        title: string;
        amount: number;
        category: string;
        paymentMethod?: string;
        date: string;
        monthKey: string;
        note?: string;
      }> = [];

      for (const row of rows) {
        const check = validateTransactionInput(row);
        if (check.valid && check.sanitized) {
          validated.push({
            type: check.sanitized.type,
            title: check.sanitized.title,
            amount: check.sanitized.amount,
            category: check.sanitized.category,
            ...(check.sanitized.paymentMethod
              ? { paymentMethod: check.sanitized.paymentMethod }
              : {}),
            date: check.sanitized.date,
            monthKey: check.sanitized.monthKey,
            note: check.sanitized.note,
          });
        }
      }

      if (validated.length === 0) {
        return {
          ok: false,
          importedCount: 0,
          newCategoriesAdded: 0,
          error: 'No valid transactions were found to import.',
        };
      }

      let updatedCatalog = activeCategories;
      let newCategoriesAdded = 0;
      let updatedPaymentMethods = activePaymentMethods;
      let newPaymentMethodsAdded = 0;

      if (addNewCategories) {
        for (const item of validated) {
          const existing = updatedCatalog[item.type].some(
            (c) => c.toLowerCase() === item.category.toLowerCase(),
          );
          if (!existing) {
            const added = addCategoryToCatalog(updatedCatalog, item.type, item.category);
            if (added.ok) {
              updatedCatalog = added.catalog;
              newCategoriesAdded += 1;
            }
          }
          if (item.paymentMethod) {
            const pmExists = updatedPaymentMethods.some(
              (m) => m.toLowerCase() === item.paymentMethod!.toLowerCase(),
            );
            if (!pmExists) {
              const addedPm = addPaymentMethodToList(updatedPaymentMethods, item.paymentMethod);
              if (addedPm.ok) {
                updatedPaymentMethods = addedPm.paymentMethods;
                newPaymentMethodsAdded += 1;
              }
            }
          }
        }
      }

      const latestMonthKey = validated.reduce(
        (max, item) => (item.monthKey > max ? item.monthKey : max),
        validated[0].monthKey,
      );

      const nowIso = new Date().toISOString();
      const ownerId = isCloudMode && user ? user.uid : 'local-user';
      const createdTransactions: Transaction[] = validated.map((item) => ({
        id: generateSafeId('tx'),
        userId: ownerId,
        type: item.type,
        title: item.title,
        amount: item.amount,
        category: item.category,
        ...(item.paymentMethod ? { paymentMethod: item.paymentMethod } : {}),
        date: item.date,
        monthKey: item.monthKey,
        ...(item.note ? { note: item.note } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      }));

      if (!isCloudMode || !user) {
        setLocalData((prev) => ({
          ...prev,
          transactions: [...createdTransactions, ...prev.transactions],
          preferences:
            newCategoriesAdded > 0 || newPaymentMethodsAdded > 0
              ? {
                  ...prev.preferences,
                  ...(newCategoriesAdded > 0 ? { categories: updatedCatalog } : {}),
                  ...(newPaymentMethodsAdded > 0
                    ? { paymentMethods: updatedPaymentMethods }
                    : {}),
                }
              : prev.preferences,
        }));
        announce(`Imported ${createdTransactions.length} transactions from spreadsheet.`);
        return {
          ok: true,
          importedCount: createdTransactions.length,
          newCategoriesAdded,
          latestMonthKey,
        };
      }

      const uid = user.uid;
      const path = `users/${uid}/transactions`;
      const CHUNK_SIZE = 400;

      try {
        for (let i = 0; i < createdTransactions.length; i += CHUNK_SIZE) {
          const chunk = createdTransactions.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);

          if (i === 0 && (newCategoriesAdded > 0 || newPaymentMethodsAdded > 0)) {
            batch.update(doc(db, 'users', uid), {
              ...(newCategoriesAdded > 0 ? { categories: updatedCatalog } : {}),
              ...(newPaymentMethodsAdded > 0 ? { paymentMethods: updatedPaymentMethods } : {}),
              updatedAt: serverTimestamp(),
            });
          }

          for (const tx of chunk) {
            batch.set(doc(db, 'users', uid, 'transactions', tx.id), {
              userId: uid,
              type: tx.type,
              title: tx.title,
              amount: tx.amount,
              category: tx.category,
              ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod } : {}),
              date: tx.date,
              monthKey: tx.monthKey,
              ...(tx.note ? { note: tx.note } : {}),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          await batch.commit();
        }

        if (newCategoriesAdded > 0 || newPaymentMethodsAdded > 0) {
          setCloudPreferences((prev) => ({
            ...prev,
            ...(newCategoriesAdded > 0 ? { categories: updatedCatalog } : {}),
            ...(newPaymentMethodsAdded > 0 ? { paymentMethods: updatedPaymentMethods } : {}),
          }));
        }

        announce(`Imported ${createdTransactions.length} transactions to your cloud account.`);
        return {
          ok: true,
          importedCount: createdTransactions.length,
          newCategoriesAdded,
          latestMonthKey,
        };
      } catch (err) {
        reportFirestoreError(err, OperationType.WRITE, path);
        return {
          ok: false,
          importedCount: 0,
          newCategoriesAdded: 0,
          error: 'Could not import transactions to cloud. Please try again.',
        };
      }
    },
    [activeCategories, activePaymentMethods, isCloudMode, user, announce, reportFirestoreError],
  );

  // Explicit user-triggered starter data seed for empty cloud accounts (<= 10 docs)
  const loadStarterDataToCloud = useCallback(async () => {
    if (!isCloudMode || !user) return;
    const uid = user.uid;
    const m0 = getCurrentMonthKey();
    const seed = createSeedDataset(uid, m0);
    const starterTxs = seed.transactions.filter((t) => t.monthKey === m0).slice(0, 5);
    const starterBudgets = seed.budgets.slice(0, 3);
    const starterGoals = seed.savingsGoals.slice(0, 2);

    const path = `users/${uid}/transactions`;
    try {
      const batch = writeBatch(db);
      for (const tx of starterTxs) {
        batch.set(doc(db, 'users', uid, 'transactions', tx.id), {
          userId: uid,
          type: tx.type,
          title: tx.title,
          amount: tx.amount,
          category: tx.category,
          ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod } : {}),
          date: tx.date,
          monthKey: tx.monthKey,
          ...(tx.note ? { note: tx.note } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const b of starterBudgets) {
        batch.set(doc(db, 'users', uid, 'budgets', b.id), {
          userId: uid,
          monthKey: b.monthKey,
          category: b.category,
          limitAmount: b.limitAmount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const g of starterGoals) {
        batch.set(doc(db, 'users', uid, 'savingsGoals', g.id), {
          userId: uid,
          name: g.name,
          targetAmount: g.targetAmount,
          savedAmount: g.savedAmount,
          targetDate: g.targetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      announce('Loaded sample budget, goals, and transactions into your cloud workspace.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, [isCloudMode, user, announce]);

  // Explicit user-triggered migration of existing local workspace data into an empty cloud account
  const syncLocalDataToCloud = useCallback(async () => {
    if (!isCloudMode || !user) return;
    const uid = user.uid;
    const path = `users/${uid}/transactions`;
    try {
      const batch = writeBatch(db);
      const safeId = (prefix: string, raw: string) =>
        /^[a-zA-Z0-9_-]{1,128}$/.test(raw) ? raw : generateSafeId(prefix);

      const txsToSync = localData.transactions.slice(0, 20);
      for (const tx of txsToSync) {
        const id = safeId('tx', tx.id);
        batch.set(doc(db, 'users', uid, 'transactions', id), {
          userId: uid,
          type: tx.type,
          title: tx.title.trim().slice(0, 120) || 'Entry',
          amount: roundMoney(Math.max(0.01, tx.amount)),
          category: tx.category,
          ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod.trim().slice(0, 40) } : {}),
          date: tx.date,
          monthKey: tx.monthKey,
          ...(tx.note ? { note: tx.note.trim().slice(0, 300) } : {}),
          ...(tx.savingsGoalId && /^[a-zA-Z0-9_-]{1,128}$/.test(tx.savingsGoalId)
            ? { savingsGoalId: tx.savingsGoalId }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const budgetsToSync = localData.budgets.slice(0, 12);
      for (const b of budgetsToSync) {
        const id = safeId('budget', b.id);
        batch.set(doc(db, 'users', uid, 'budgets', id), {
          userId: uid,
          monthKey: b.monthKey,
          category: b.category,
          limitAmount: roundMoney(Math.max(0.01, b.limitAmount)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const goalsToSync = localData.savingsGoals.slice(0, 8);
      for (const g of goalsToSync) {
        const id = safeId('goal', g.id);
        batch.set(doc(db, 'users', uid, 'savingsGoals', id), {
          userId: uid,
          name: g.name.trim().slice(0, 80) || 'Savings Goal',
          targetAmount: roundMoney(Math.max(0.01, g.targetAmount)),
          savedAmount: roundMoney(Math.max(0, g.savedAmount)),
          targetDate: g.targetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      announce('Synced your local budgets, goals, and recent transactions to your Google account.');
    } catch (err) {
      reportFirestoreError(err, OperationType.WRITE, path);
    }
  }, [isCloudMode, user, localData, announce, reportFirestoreError]);

  const hasLocalDataToSync =
    localData.transactions.length > 0 ||
    localData.budgets.length > 0 ||
    localData.savingsGoals.length > 0;

  return {
    user,
    authReady,
    isCloudMode,
    loading: isCloudMode && loadingCloud,
    authBusy,
    errorMessage,
    errorHint,
    errorRetryable,
    announcement,
    hasLocalDataToSync,
    transactions: isCloudMode ? cloudTransactions : localData.transactions,
    budgets: isCloudMode ? cloudBudgets : localData.budgets,
    savingsGoals: isCloudMode ? cloudGoals : localData.savingsGoals,
    preferences: isCloudMode ? cloudPreferences : localData.preferences,
    categories: activeCategories,
    paymentMethods: activePaymentMethods,
    signInWithGoogle,
    signOutUser,
    dismissError,
    addTransaction,
    deleteTransaction,
    upsertBudget,
    deleteBudget,
    addSavingsGoal,
    contributeToSavingsGoal,
    deleteSavingsGoal,
    updatePreferences,
    addCategory,
    removeCategory,
    addPaymentMethod,
    removePaymentMethod,
    importTransactionsBatch,
    loadStarterDataToCloud,
    syncLocalDataToCloud,
  };
}
