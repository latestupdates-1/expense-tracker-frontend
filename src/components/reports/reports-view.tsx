"use client";

import { Download } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { getCategorySpending, getMonthlyReport } from "@/lib/api/dashboard";
import type { ReportExportFormat } from "@/lib/api/reports";
import type { CategorySpendingReport, MonthlySummary } from "@/lib/api/types";
import {
  mapCategorySpendingError,
  mapMonthlyReportError,
} from "@/lib/auth/errors";
import { getAvailableYears, getVisibleMonths } from "@/lib/data/dashboard";
import {
  areReportFiltersEqual,
  buildReportSearchParams,
  formatCategoryPeriodAnnouncement,
  formatCategoryPeriodSubtitle,
  getCategoryPeriodRange,
  parseReportFilters,
  type CategoryPeriod,
  type ChartMonthSelection,
  type ReportFilters,
} from "@/lib/reports";

import { CategorySpendingCard } from "./category-spending-card";
import { ExportReportDialog } from "./export-report-dialog";
import { YearlyOverviewCard } from "./yearly-overview-card";

interface MonthlyState {
  /** Year the current state (data, loading or error) belongs to. */
  year: number | null;
  data: MonthlySummary[] | null;
  loading: boolean;
  error: string | null;
}

interface CategorySpendingState {
  /** Date-range key (`startDate|endDate`) the current state belongs to. */
  rangeKey: string | null;
  data: CategorySpendingReport | null;
  loading: boolean;
  error: string | null;
}

const INITIAL_MONTHLY_STATE: MonthlyState = {
  year: null,
  data: null,
  loading: true,
  error: null,
};

const INITIAL_SPENDING_STATE: CategorySpendingState = {
  rangeKey: null,
  data: null,
  loading: true,
  error: null,
};

function buildRangeKey(startDate: string, endDate: string): string {
  return `${startDate}|${endDate}`;
}

/**
 * Reports page orchestrator.
 *
 * One period model drives both cards: the yearly overview follows `year`
 * (current + previous four years), while the spending-by-category card
 * follows `categoryPeriod` — the selected year by default, or a month /
 * preset / custom range. The yearly overview and category breakdown load and
 * fail independently, so one failing request never blanks the other card.
 * Filters are mirrored in the URL with the native History API (`year`,
 * `period`, `month`, `from`, `to`) so views can be shared and refreshed.
 */
export function ReportsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { notify } = useToast();

  const [now] = useState(() => new Date());
  const years = useMemo(() => getAvailableYears(now), [now]);
  const currentYear = years[0];
  const currentMonth = now.getMonth() + 1;

  const [filters, setFilters] = useState<ReportFilters>(() =>
    parseReportFilters(searchParams.toString(), now),
  );

  const [monthly, setMonthly] = useState<MonthlyState>(INITIAL_MONTHLY_STATE);
  const [spending, setSpending] =
    useState<CategorySpendingState>(INITIAL_SPENDING_STATE);
  const [monthlyReloadToken, setMonthlyReloadToken] = useState(0);
  const [spendingReloadToken, setSpendingReloadToken] = useState(0);
  const [periodAnnouncement, setPeriodAnnouncement] = useState("");
  const [exportOpen, setExportOpen] = useState(false);

  const exportTriggerRef = useRef<HTMLButtonElement>(null);
  const filtersRef = useRef(filters);
  /** URL query strings written by this page whose router echo can be ignored. */
  const pendingOwnWritesRef = useRef<Set<string>>(new Set());
  const monthlyRequestRef = useRef(0);
  const spendingRequestRef = useRef(0);
  const lastAnnouncedSubtitleRef = useRef<string | null>(null);

  const urlSearch = searchParams.toString();

  const categoryRange = useMemo(
    () => getCategoryPeriodRange(filters.categoryPeriod, filters.year, now),
    [filters.categoryPeriod, filters.year, now],
  );

  const selectedMonth = useMemo<ChartMonthSelection | null>(
    () =>
      filters.categoryPeriod.mode === "month"
        ? { year: filters.categoryPeriod.year, month: filters.categoryPeriod.month }
        : null,
    [filters.categoryPeriod],
  );

  const categorySubtitle = formatCategoryPeriodSubtitle(
    filters.categoryPeriod,
    filters.year,
    now,
  );
  const announcement = formatCategoryPeriodAnnouncement(filters, now);

  /* ---------------------------------------------------------------------- */
  /* Callbacks                                                               */
  /* ---------------------------------------------------------------------- */

  /**
   * Applies a filter change locally right away and mirrors it into the URL
   * with the native History API (no navigation, no server round-trip).
   */
  const replaceFilters = useCallback(
    (next: ReportFilters) => {
      if (areReportFiltersEqual(filtersRef.current, next)) return;

      filtersRef.current = next;
      setFilters(next);

      const qs = buildReportSearchParams(next, currentYear);
      const pending = pendingOwnWritesRef.current;
      pending.add(qs);
      if (pending.size > 20) {
        pending.clear();
        pending.add(qs);
      }

      try {
        const url = new URL(window.location.href);
        url.search = qs;
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      } catch {
        // URL sync is best-effort; filters still apply locally.
      }
    },
    [currentYear],
  );

  /**
   * Changing the year keeps preset and custom category periods; year mode and
   * a clicked month follow the new year by returning to year mode.
   */
  const handleYearChange = useCallback(
    (nextYear: number) => {
      if (!years.includes(nextYear)) return;
      const current = filtersRef.current;
      if (current.year === nextYear) return;
      const nextPeriod: CategoryPeriod =
        current.categoryPeriod.mode === "year" ||
        current.categoryPeriod.mode === "month"
          ? { mode: "year" }
          : current.categoryPeriod;
      replaceFilters({ year: nextYear, categoryPeriod: nextPeriod });
    },
    [replaceFilters, years],
  );

  /** Chart/table month click: selects that month, or clears back to year mode. */
  const handleMonthToggle = useCallback(
    (selection: ChartMonthSelection | null) => {
      const current = filtersRef.current;
      let nextPeriod: CategoryPeriod;
      if (selection === null) {
        nextPeriod = { mode: "year" };
      } else {
        if (selection.year !== current.year) return;
        if (!Number.isInteger(selection.month) || selection.month < 1 || selection.month > 12) {
          return;
        }
        nextPeriod = { mode: "month", year: selection.year, month: selection.month };
      }
      const next: ReportFilters = { year: current.year, categoryPeriod: nextPeriod };
      if (areReportFiltersEqual(current, next)) return;
      replaceFilters(next);
    },
    [replaceFilters],
  );

  const handleCategoryPeriodChange = useCallback(
    (categoryPeriod: CategoryPeriod) => {
      const current = filtersRef.current;
      const next: ReportFilters = { ...current, categoryPeriod };
      if (areReportFiltersEqual(current, next)) return;
      replaceFilters(next);
    },
    [replaceFilters],
  );

  const loadMonthly = useCallback(
    async (targetYear: number) => {
      const requestId = ++monthlyRequestRef.current;
      setMonthly({ year: targetYear, data: null, loading: true, error: null });

      try {
        // The current year's future months are zero on the backend; request
        // only elapsed months so past years stay the only twelve-month view.
        const months = targetYear === currentYear ? currentMonth : 12;
        const report = await getMonthlyReport(targetYear, months);
        if (requestId !== monthlyRequestRef.current) return;
        setMonthly({
          year: targetYear,
          data: report.months,
          loading: false,
          error: null,
        });
      } catch (error) {
        if (requestId !== monthlyRequestRef.current) return;
        const friendly = mapMonthlyReportError(error);
        if (friendly.sessionExpired) {
          router.replace("/login?reason=expired");
        }
        setMonthly({
          year: targetYear,
          data: null,
          loading: false,
          error: friendly.message,
        });
      }
    },
    [router, currentYear, currentMonth],
  );

  const loadCategorySpending = useCallback(
    async (startDate: string, endDate: string) => {
      const requestId = ++spendingRequestRef.current;
      const rangeKey = buildRangeKey(startDate, endDate);
      setSpending({ rangeKey, data: null, loading: true, error: null });

      try {
        const report = await getCategorySpending({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        });
        if (requestId !== spendingRequestRef.current) return;
        setSpending({ rangeKey, data: report, loading: false, error: null });
      } catch (error) {
        if (requestId !== spendingRequestRef.current) return;
        const friendly = mapCategorySpendingError(error);
        if (friendly.sessionExpired) {
          router.replace("/login?reason=expired");
        }
        setSpending({
          rangeKey,
          data: null,
          loading: false,
          error: friendly.message,
        });
      }
    },
    [router],
  );

  const retryMonthly = useCallback(() => {
    setMonthlyReloadToken((token) => token + 1);
  }, []);

  const retrySpending = useCallback(() => {
    setSpendingReloadToken((token) => token + 1);
  }, []);

  const closeExportDialog = useCallback(() => {
    setExportOpen(false);
  }, []);

  // Return focus to the Export report button once the dialog has actually been
  // removed from the DOM (focusing earlier can be ignored while the modal is
  // still open and the rest of the page is inert).
  const wasExportOpenRef = useRef(false);
  useEffect(() => {
    if (wasExportOpenRef.current && !exportOpen) {
      exportTriggerRef.current?.focus({ preventScroll: true });
    }
    wasExportOpenRef.current = exportOpen;
  }, [exportOpen]);

  const handleReportDownloaded = useCallback(
    (format: ReportExportFormat) => {
      notify(format === "pdf" ? "Report downloaded" : "CSV downloaded", {
        tone: "success",
      });
      closeExportDialog();
    },
    [closeExportDialog, notify],
  );

  /* ---------------------------------------------------------------------- */
  /* Effects                                                                 */
  /* ---------------------------------------------------------------------- */

  // Keep the latest applied filters available to async callbacks.
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Adopt external URL changes (browser back/forward, shared links) without
  // echoing our own `replaceState` writes back into state.
  useEffect(() => {
    const currentKey = buildReportSearchParams(filtersRef.current, currentYear);
    if (urlSearch === currentKey) {
      pendingOwnWritesRef.current.delete(urlSearch);
      return;
    }
    if (pendingOwnWritesRef.current.has(urlSearch)) {
      pendingOwnWritesRef.current.delete(urlSearch);
      return;
    }

    const timer = window.setTimeout(() => {
      const parsed = parseReportFilters(urlSearch, now);
      if (areReportFiltersEqual(parsed, filtersRef.current)) return;
      pendingOwnWritesRef.current.clear();
      filtersRef.current = parsed;
      setFilters(parsed);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [urlSearch, currentYear, now]);

  // Fetch the yearly overview whenever the selected year changes or a retry
  // is requested.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMonthly(filtersRef.current.year);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filters.year, monthlyReloadToken, loadMonthly]);

  // Fetch the category breakdown whenever the applied range changes or a
  // retry is requested.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const current = filtersRef.current;
      const range = getCategoryPeriodRange(
        current.categoryPeriod,
        current.year,
        now,
      );
      void loadCategorySpending(range.startDate, range.endDate);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    categoryRange.startDate,
    categoryRange.endDate,
    spendingReloadToken,
    loadCategorySpending,
    now,
  ]);

  // Politely announce category period changes. The initial mount is silent;
  // repeating the same text alternates a zero-width space so it is re-read.
  useEffect(() => {
    if (lastAnnouncedSubtitleRef.current === null) {
      lastAnnouncedSubtitleRef.current = categorySubtitle;
      return;
    }
    if (lastAnnouncedSubtitleRef.current === categorySubtitle) return;
    lastAnnouncedSubtitleRef.current = categorySubtitle;
    const timer = window.setTimeout(() => {
      setPeriodAnnouncement((current) =>
        current === announcement ? `${announcement}\u200B` : announcement,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [categorySubtitle, announcement]);

  /* ---------------------------------------------------------------------- */
  /* Derived values                                                          */
  /* ---------------------------------------------------------------------- */

  const visibleMonths = useMemo(() => {
    if (monthly.year !== filters.year || !monthly.data) return [];
    return getVisibleMonths(monthly.data, filters.year, now);
  }, [monthly, filters.year, now]);

  const monthlyForYear = monthly.year === filters.year ? monthly : null;
  const monthlyLoading = monthlyForYear ? monthlyForYear.loading : true;
  const monthlyError = monthlyForYear?.error ?? null;

  const spendingRangeKey = buildRangeKey(
    categoryRange.startDate,
    categoryRange.endDate,
  );
  const spendingForRange =
    spending.rangeKey === spendingRangeKey ? spending : null;
  const spendingData = spendingForRange?.data ?? null;
  const spendingLoading = spendingForRange ? spendingForRange.loading : true;
  const spendingError = spendingForRange?.error ?? null;

  return (
    <>
      <div className="space-y-6">
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {periodAnnouncement}
        </p>

        <header className="flex items-start justify-between gap-4 sm:gap-6">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-8">
              Reports
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Understand your spending with category breakdowns over time.
            </p>
          </div>
          <button
            ref={exportTriggerRef}
            type="button"
            onClick={() => setExportOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={exportOpen}
            aria-label="Export report"
            data-export-report-trigger=""
            className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-control border border-line bg-surface text-ink transition-colors duration-150 hover:bg-subtle active:bg-subtle-strong sm:h-10 sm:w-auto sm:gap-2 sm:px-4"
          >
            <Download className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden text-sm font-medium sm:inline">
              Export report
            </span>
          </button>
        </header>

        <YearlyOverviewCard
          year={filters.year}
          years={years}
          months={visibleMonths}
          currentMonth={currentMonth}
          selectedMonth={selectedMonth}
          loading={monthlyLoading}
          error={monthlyError}
          onYearChange={handleYearChange}
          onMonthToggle={handleMonthToggle}
          onRetry={retryMonthly}
        />

        <CategorySpendingCard
          year={filters.year}
          period={filters.categoryPeriod}
          range={categoryRange}
          now={now}
          report={spendingData}
          loading={spendingLoading}
          error={spendingError}
          onPeriodChange={handleCategoryPeriodChange}
          onRetry={retrySpending}
        />
      </div>

      {exportOpen ? (
        <ExportReportDialog
          onClose={closeExportDialog}
          onDownloaded={handleReportDownloaded}
        />
      ) : null}
    </>
  );
}
