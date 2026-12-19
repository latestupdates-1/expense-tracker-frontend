"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import { useShell } from "@/components/layout/shell-context";
import { useToast } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/client";
import {
  getCategories,
  getDashboardSummary,
  getMonthlyReport,
  getRecentTransactions,
} from "@/lib/api/dashboard";
import type {
  DashboardSummary,
  MonthlySummary,
  Transaction,
  TransactionCategory,
} from "@/lib/api/types";
import {
  GENERIC_ERROR_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  isUnauthorizedError,
} from "@/lib/auth/errors";
import {
  getAvailableYears,
  getCurrentYear,
  getVisibleMonths,
} from "@/lib/data/dashboard";
import { isAnyDialogOpen, isEditableTarget } from "@/lib/utils";

import { AddTransactionDialog } from "./add-transaction-dialog";

const RECENT_LIMIT = 5;
const YEAR_PARAM = "year";

interface SectionState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function createSectionState<T>(): SectionState<T> {
  return { data: null, loading: true, error: null };
}

function getLoadErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return NETWORK_ERROR_MESSAGE;
    if (error.status === 401) {
      return "Your session has expired. Please sign in again.";
    }
    if (error.status === 403) {
      return "We couldn't verify that request. Refresh the page and try again.";
    }
    if (error.status >= 500) return GENERIC_ERROR_MESSAGE;
    return fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

interface LoadOptions {
  /** Keep showing existing data while re-fetching (used by `refreshAll`). */
  keepData?: boolean;
  /** Skip the synchronous "loading" update (state is already loading). */
  skipPending?: boolean;
}

export interface DashboardContextValue {
  /* Summary (balance + monthly income/expenses) */
  summary: DashboardSummary | null;
  summaryLoading: boolean;
  summaryError: string | null;
  retrySummary: () => void;

  /* Monthly activity chart */
  year: number;
  years: number[];
  visibleMonths: MonthlySummary[];
  monthlyLoading: boolean;
  monthlyError: string | null;
  changeYear: (year: number) => void;
  retryMonthly: () => void;

  /* Recent transactions */
  recentTransactions: Transaction[];
  recentLoading: boolean;
  recentError: string | null;
  retryRecent: () => void;
  addedTransactions: Transaction[];

  /** Re-fetches summary, monthly activity and recent transactions in parallel. */
  refreshAll: () => Promise<void>;

  /* Add Transaction dialog */
  addTransactionOpen: boolean;
  openAddTransaction: () => void;
  closeAddTransaction: () => void;
  handleTransactionCreated: (transaction: Transaction) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboard(): DashboardContextValue {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used inside <DashboardProvider>.");
  }
  return context;
}

function focusAddTransactionTrigger(preferred: HTMLElement | null) {
  const triggers = Array.from(
    document.querySelectorAll<HTMLElement>("[data-add-transaction-trigger]"),
  );
  const candidates = [preferred, ...triggers];
  for (const candidate of candidates) {
    if (!candidate || !document.contains(candidate)) continue;
    // `getClientRects().length > 0` is true for visible fixed elements too.
    if (candidate.getClientRects().length === 0) continue;
    candidate.focus();
    return;
  }
}

interface DashboardProviderProps {
  children: ReactNode;
}

/**
 * Client-side orchestrator for the dashboard.
 *
 * Each section (summary, chart, recent transactions) loads and fails
 * independently so one failing request never blanks the rest of the page.
 * Retrying a section re-fetches only that section; `refreshAll` re-fetches all
 * three in parallel after a successful Add Transaction. Categories are loaded
 * alongside the dashboard sections for the Add Transaction dialog.
 */
export function DashboardProvider({ children }: DashboardProviderProps) {
  const router = useRouter();
  const currency = useCurrency();
  const { notify } = useToast();
  const { mobileNavOpen } = useShell();

  const [now] = useState(() => new Date());
  const years = useMemo(() => getAvailableYears(now), [now]);

  const [year, setYear] = useState<number>(() => getCurrentYear());

  const [summary, setSummary] = useState<SectionState<DashboardSummary>>(createSectionState);
  const [monthly, setMonthly] = useState<SectionState<MonthlySummary[]>>(createSectionState);
  const [recent, setRecent] = useState<SectionState<Transaction[]>>(createSectionState);

  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [addedTransactions, setAddedTransactions] = useState<Transaction[]>([]);

  const [addTransactionOpen, setAddTransactionOpen] = useState(false);
  const dialogOpenerRef = useRef<HTMLElement | null>(null);

  const summaryRequestRef = useRef(0);
  const monthlyRequestRef = useRef(0);
  const recentRequestRef = useRef(0);
  const categoriesRequestRef = useRef(0);
  const yearRef = useRef(year);

  useEffect(() => {
    yearRef.current = year;
  }, [year]);

  /* ---------------------------------------------------------------------- */
  /* Loaders                                                                 */
  /* ---------------------------------------------------------------------- */

  const loadSummary = useCallback(async (options?: LoadOptions) => {
    const requestId = ++summaryRequestRef.current;
    if (!options?.skipPending) {
      setSummary((current) => ({
        data: options?.keepData ? current.data : null,
        loading: true,
        error: null,
      }));
    }
    try {
      const data = await getDashboardSummary();
      if (requestId !== summaryRequestRef.current) return;
      setSummary({ data, loading: false, error: null });
    } catch (error) {
      if (requestId !== summaryRequestRef.current) return;
      if (isUnauthorizedError(error)) router.replace("/login?reason=expired");
      setSummary({
        data: null,
        loading: false,
        error: getLoadErrorMessage(error, "We couldn't load your summary right now."),
      });
    }
  }, [router]);

  const loadMonthly = useCallback(async (targetYear: number, options?: LoadOptions) => {
    const requestId = ++monthlyRequestRef.current;
    if (!options?.skipPending) {
      setMonthly((current) => ({
        data: options?.keepData && current.data ? current.data : null,
        loading: true,
        error: null,
      }));
    }
    try {
      const report = await getMonthlyReport(targetYear);
      if (requestId !== monthlyRequestRef.current) return;
      setMonthly({ data: report.months, loading: false, error: null });
    } catch (error) {
      if (requestId !== monthlyRequestRef.current) return;
      if (isUnauthorizedError(error)) router.replace("/login?reason=expired");
      setMonthly({
        data: null,
        loading: false,
        error: getLoadErrorMessage(error, "We couldn't load monthly activity right now."),
      });
    }
  }, [router]);

  const loadRecent = useCallback(async (options?: LoadOptions) => {
    const requestId = ++recentRequestRef.current;
    if (!options?.skipPending) {
      setRecent((current) => ({
        data: options?.keepData ? current.data : null,
        loading: true,
        error: null,
      }));
    }
    try {
      const result = await getRecentTransactions(RECENT_LIMIT);
      if (requestId !== recentRequestRef.current) return;
      setRecent({ data: result.transactions, loading: false, error: null });
    } catch (error) {
      if (requestId !== recentRequestRef.current) return;
      if (isUnauthorizedError(error)) router.replace("/login?reason=expired");
      setRecent({
        data: null,
        loading: false,
        error: getLoadErrorMessage(error, "We couldn't load recent transactions right now."),
      });
    }
  }, [router]);

  const loadCategories = useCallback(async (options?: LoadOptions) => {
    const requestId = ++categoriesRequestRef.current;
    if (!options?.skipPending) {
      setCategoriesLoading(true);
      setCategoriesError(null);
    }
    try {
      const result = await getCategories();
      if (requestId !== categoriesRequestRef.current) return;
      setCategories(
        result.categories.map(({ id, name, type }) => ({ id, name, type })),
      );
      setCategoriesLoading(false);
      setCategoriesError(null);
    } catch (error) {
      if (requestId !== categoriesRequestRef.current) return;
      if (isUnauthorizedError(error)) router.replace("/login?reason=expired");
      setCategoriesLoading(false);
      setCategoriesError(
        getLoadErrorMessage(error, "We couldn't load your categories right now."),
      );
    }
  }, [router]);

  /* ---------------------------------------------------------------------- */
  /* Initial load                                                            */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    let initialYear = getCurrentYear();
    try {
      const requested = Number(new URLSearchParams(window.location.search).get(YEAR_PARAM));
      if (Number.isInteger(requested) && years.includes(requested)) {
        initialYear = requested;
      }
    } catch {
      // Ignore malformed URLs and keep the current year.
    }
    if (initialYear !== yearRef.current) {
      yearRef.current = initialYear;
      setYear(initialYear);
    }

    // Kick off the requests in parallel. Deferring to a task keeps the effect
    // body free of synchronous state updates; initial state is already
    // "loading", so the loaders skip the pending update.
    const timer = window.setTimeout(() => {
      void loadSummary({ skipPending: true });
      void loadRecent({ skipPending: true });
      void loadMonthly(initialYear, { skipPending: true });
      void loadCategories({ skipPending: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [years, loadSummary, loadMonthly, loadRecent, loadCategories]);

  /* ---------------------------------------------------------------------- */
  /* Section actions                                                         */
  /* ---------------------------------------------------------------------- */

  const retrySummary = useCallback(() => {
    void loadSummary();
  }, [loadSummary]);

  const retryRecent = useCallback(() => {
    void loadRecent();
  }, [loadRecent]);

  const retryMonthly = useCallback(() => {
    void loadMonthly(yearRef.current);
  }, [loadMonthly]);

  const retryCategories = useCallback(() => {
    void loadCategories();
  }, [loadCategories]);

  const changeYear = useCallback(
    (nextYear: number) => {
      if (!years.includes(nextYear) || nextYear === yearRef.current) return;
      yearRef.current = nextYear;
      setYear(nextYear);

      // Keep the URL shareable (?year=) without a navigation, preserving any
      // other query parameters.
      try {
        const url = new URL(window.location.href);
        if (nextYear === years[0]) {
          url.searchParams.delete(YEAR_PARAM);
        } else {
          url.searchParams.set(YEAR_PARAM, String(nextYear));
        }
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // History updates are best-effort only.
      }

      void loadMonthly(nextYear);
    },
    [years, loadMonthly],
  );

  const refreshAll = useCallback(async () => {
    await Promise.allSettled([
      loadSummary({ keepData: true }),
      loadMonthly(yearRef.current, { keepData: true }),
      loadRecent({ keepData: true }),
    ]);
  }, [loadSummary, loadMonthly, loadRecent]);

  /* ---------------------------------------------------------------------- */
  /* Add Transaction dialog                                                  */
  /* ---------------------------------------------------------------------- */

  const openAddTransaction = useCallback(() => {
    const active = document.activeElement;
    dialogOpenerRef.current = active instanceof HTMLElement ? active : null;
    setAddTransactionOpen(true);
  }, []);

  const closeAddTransaction = useCallback(() => {
    setAddTransactionOpen(false);
    const opener = dialogOpenerRef.current;
    window.requestAnimationFrame(() => focusAddTransactionTrigger(opener));
  }, []);

  const handleTransactionCreated = useCallback(
    (transaction: Transaction) => {
      setAddedTransactions((current) => [transaction, ...current]);
      notify("Transaction added", {
        tone: "success",
        description: `${transaction.description} · ${currency.formatSignedAmount(transaction.amount, transaction.type)}`,
      });
      closeAddTransaction();
      void refreshAll();
    },
    [notify, closeAddTransaction, refreshAll, currency],
  );

  // `N` opens the Add Transaction dialog (ignored while typing or in a dialog).
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "n") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.repeat) return;
      if (isEditableTarget(event.target)) return;
      if (addTransactionOpen || mobileNavOpen || isAnyDialogOpen()) return;

      event.preventDefault();
      openAddTransaction();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [addTransactionOpen, mobileNavOpen, openAddTransaction]);

  /* ---------------------------------------------------------------------- */
  /* Derived values                                                          */
  /* ---------------------------------------------------------------------- */

  const visibleMonths = useMemo(
    () => (monthly.data ? getVisibleMonths(monthly.data, year, now) : []),
    [monthly.data, year, now],
  );

  const value = useMemo<DashboardContextValue>(
    () => ({
      summary: summary.data,
      summaryLoading: summary.loading,
      summaryError: summary.error,
      retrySummary,
      year,
      years,
      visibleMonths,
      monthlyLoading: monthly.loading,
      monthlyError: monthly.error,
      changeYear,
      retryMonthly,
      recentTransactions: recent.data ?? [],
      recentLoading: recent.loading,
      recentError: recent.error,
      retryRecent,
      addedTransactions,
      refreshAll,
      addTransactionOpen,
      openAddTransaction,
      closeAddTransaction,
      handleTransactionCreated,
    }),
    [
      summary,
      retrySummary,
      year,
      years,
      visibleMonths,
      monthly,
      changeYear,
      retryMonthly,
      recent,
      retryRecent,
      addedTransactions,
      refreshAll,
      addTransactionOpen,
      openAddTransaction,
      closeAddTransaction,
      handleTransactionCreated,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
      {addTransactionOpen ? (
        <AddTransactionDialog
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onRetryCategories={retryCategories}
          onClose={closeAddTransaction}
          onSaved={handleTransactionCreated}
        />
      ) : null}
    </DashboardContext.Provider>
  );
}
