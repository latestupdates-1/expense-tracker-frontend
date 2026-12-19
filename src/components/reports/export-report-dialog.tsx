"use client";

import { CircleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/field";
import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { isAbortError } from "@/lib/api/client";
import {
  downloadReport,
  type ReportExportFormat,
  type ReportExportKind,
  type ReportExportParams,
  type ReportExportType,
} from "@/lib/api/reports";
import { listTransactions } from "@/lib/api/transactions";
import {
  REPORT_EXPORT_NO_DATA_MESSAGE,
  mapReportExportError,
  type ReportExportFriendlyError,
} from "@/lib/auth/errors";
import { getAvailableYears } from "@/lib/data/dashboard";
import { formatMonthName, formatMonthYear } from "@/lib/date";
import {
  getMonthPeriodRange,
  getYearModeRange,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

const SUMMARY_DEBOUNCE_MS = 300;
const SLOW_REQUEST_MS = 8000;
const CLOSE_ANIMATION_MS = 180;

const PREPARING_MESSAGE = "Preparing your report…";
const SLOW_MESSAGE =
  "Still preparing… large reports can take a little longer.";

const REPORT_TYPE_OPTIONS: ReadonlyArray<SegmentedControlOption<ReportExportType>> =
  [
    { value: "monthly", label: "Monthly" },
    { value: "yearly", label: "Yearly" },
  ];

const FORMAT_OPTIONS: ReadonlyArray<SegmentedControlOption<ReportExportFormat>> = [
  { value: "pdf", label: "PDF" },
  { value: "csv", label: "CSV" },
];

const KIND_OPTIONS: ReadonlyArray<{ value: ReportExportKind; label: string }> = [
  { value: "transactions", label: "Transactions" },
  { value: "summary", label: "Monthly summary" },
  { value: "categories", label: "Category breakdown" },
];

const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1);

const fieldLabelClassName = "block text-[13px] font-medium leading-4 text-ink";
const subLabelClassName =
  "block text-xs font-medium leading-4 text-ink-secondary";

interface SummaryState {
  /** Period key the count belongs to; `null` while a new period is pending. */
  key: string | null;
  status: "loading" | "ready" | "error";
  total: number | null;
}

const INITIAL_SUMMARY: SummaryState = {
  key: null,
  status: "loading",
  total: null,
};

function periodKeyFor(
  type: ReportExportType,
  year: number,
  month: number,
): string {
  return type === "monthly" ? `monthly:${year}:${month}` : `yearly:${year}`;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface ExportReportDialogProps {
  /** Closes the dialog; the parent returns focus to the Export report button. */
  onClose: () => void;
  /** Called after the browser download starts (before the parent closes). */
  onDownloaded: (format: ReportExportFormat) => void;
}

/**
 * Export report dialog: compact centered modal from `sm` up and a bottom sheet
 * below 640px. It only collects the report parameters, previews the period's
 * transaction count and delegates file generation to the backend via
 * `downloadReport`. Nothing from the report is stored or logged client-side.
 */
export function ExportReportDialog({
  onClose,
  onDownloaded,
}: ExportReportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const currency = useCurrency();
  const idPrefix = useId();

  const [now] = useState(() => new Date());
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const years = useMemo(() => getAvailableYears(now), [now]);
  const tz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    [],
  );

  const [type, setType] = useState<ReportExportType>("monthly");
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const [format, setFormat] = useState<ReportExportFormat>("pdf");
  const [includeTransactions, setIncludeTransactions] = useState(true);
  const [kind, setKind] = useState<ReportExportKind>("transactions");

  const [working, setWorking] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<ReportExportFriendlyError | null>(null);
  const [closing, setClosing] = useState(false);
  const [summary, setSummary] = useState<SummaryState>(INITIAL_SUMMARY);
  const [announcement, setAnnouncement] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const slowTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const summaryAbortRef = useRef<AbortController | null>(null);
  const summaryRequestRef = useRef(0);

  const ids = {
    title: `${idPrefix}-title`,
    typeLabel: `${idPrefix}-type-label`,
    typeGroup: `${idPrefix}-type`,
    periodLabel: `${idPrefix}-period-label`,
    month: `${idPrefix}-month`,
    year: `${idPrefix}-year`,
    formatLabel: `${idPrefix}-format-label`,
    formatGroup: `${idPrefix}-format`,
    kind: `${idPrefix}-kind`,
    kindLabel: `${idPrefix}-kind-label`,
    error: `${idPrefix}-error`,
  };

  const effectiveKind: ReportExportKind =
    type === "monthly" && kind === "summary" ? "transactions" : kind;
  const periodKey = periodKeyFor(type, year, month);
  const summaryForPeriod = summary.key === periodKey ? summary : null;
  const summaryLoading =
    summaryForPeriod === null || summaryForPeriod.status === "loading";
  const summaryTotal =
    summaryForPeriod?.status === "ready" ? summaryForPeriod.total : null;
  const summaryEmpty = summaryTotal === 0;

  const isMonthToDate =
    type === "monthly" && year === currentYear && month === currentMonth;
  const isYearToDate = type === "yearly" && year === currentYear;
  const periodLabel =
    type === "monthly" ? formatMonthYear(month, year) : String(year);

  const errorDescribedBy = error ? ids.error : undefined;
  const submitDisabled = working || closing || summaryEmpty;
  const primaryLabel = working
    ? "Preparing…"
    : format === "pdf"
      ? "Download PDF"
      : "Download CSV";

  /* ---------------------------------------------------------------------- */
  /* Dialog lifecycle                                                        */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();

    // Focus the first control on open: the selected Report type segment.
    const firstControl = dialog.querySelector<HTMLElement>(
      '[role="radiogroup"] [role="radio"][tabindex="0"]',
    );
    (firstControl ?? dialog).focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      summaryAbortRef.current?.abort();
      if (slowTimerRef.current !== null) window.clearTimeout(slowTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    };
  }, []);

  // Keep the focused control visible when an on-screen keyboard resizes the viewport.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    function ensureFocusedVisible() {
      const active = document.activeElement;
      if (active instanceof HTMLElement && dialogRef.current?.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      }
    }

    viewport.addEventListener("resize", ensureFocusedVisible);
    return () => viewport.removeEventListener("resize", ensureFocusedVisible);
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Period transaction count (debounced, stale requests cancelled)          */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const requestId = ++summaryRequestRef.current;
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    const key = periodKeyFor(type, year, month);
    const range =
      type === "monthly"
        ? getMonthPeriodRange(year, month, now)
        : getYearModeRange(year, now);

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result = await listTransactions(
            { startDate: range.startDate, endDate: range.endDate, limit: 1 },
            { signal: controller.signal },
          );
          if (requestId !== summaryRequestRef.current || controller.signal.aborted) {
            return;
          }
          setSummary({ key, status: "ready", total: result.total });
        } catch {
          if (requestId !== summaryRequestRef.current || controller.signal.aborted) {
            return;
          }
          // Failing to preview the count never blocks the export.
          setSummary({ key, status: "error", total: null });
        }
      })();
    }, SUMMARY_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [type, year, month, now]);

  /* ---------------------------------------------------------------------- */
  /* Announcements                                                           */
  /* ---------------------------------------------------------------------- */

  const liveStatus = working
    ? slow
      ? SLOW_MESSAGE
      : PREPARING_MESSAGE
    : error
      ? error.helper
        ? `${error.message} ${error.helper}`
        : error.message
      : summaryEmpty
        ? REPORT_EXPORT_NO_DATA_MESSAGE
        : "";

  // Mirror the visible status into the polite live region, alternating a
  // zero-width space when the same text repeats so it is read again.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAnnouncement((current) =>
        current === liveStatus
          ? liveStatus
            ? `${liveStatus}\u200B`
            : ""
          : liveStatus,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [liveStatus]);

  /* ---------------------------------------------------------------------- */
  /* Request control                                                         */
  /* ---------------------------------------------------------------------- */

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }, []);

  const cancelInFlight = useCallback(() => {
    if (!abortRef.current) return;
    requestIdRef.current += 1;
    const controller = abortRef.current;
    abortRef.current = null;
    controller.abort();
    clearSlowTimer();
    setWorking(false);
    setSlow(false);
  }, [clearSlowTimer]);

  const requestClose = useCallback(() => {
    if (closing) return;
    cancelInFlight();
    if (prefersReducedMotion()) {
      onClose();
      return;
    }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, CLOSE_ANIMATION_MS);
  }, [cancelInFlight, closing, onClose]);

  const runExport = useCallback(async () => {
    if (abortRef.current || closing || summaryEmpty) return;

    const params: ReportExportParams = {
      type,
      year,
      ...(type === "monthly" ? { month } : {}),
      format,
      ...(format === "csv" ? { kind: effectiveKind } : {}),
      ...(format === "pdf" ? { includeTransactions } : {}),
      currency: currency.code,
      tz,
    };

    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;
    setWorking(true);
    setSlow(false);
    setError(null);
    clearSlowTimer();
    slowTimerRef.current = window.setTimeout(() => {
      slowTimerRef.current = null;
      if (requestId === requestIdRef.current) setSlow(true);
    }, SLOW_REQUEST_MS);

    try {
      await downloadReport(params, { signal: controller.signal });
      if (requestId !== requestIdRef.current) return;
      clearSlowTimer();
      abortRef.current = null;
      setWorking(false);
      setSlow(false);
      onDownloaded(format);
    } catch (caught) {
      if (requestId !== requestIdRef.current) return;
      clearSlowTimer();
      abortRef.current = null;
      setWorking(false);
      setSlow(false);
      if (controller.signal.aborted || isAbortError(caught)) return;
      const friendly = mapReportExportError(caught);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      setError(friendly);
    }
  }, [
    clearSlowTimer,
    closing,
    currency.code,
    effectiveKind,
    format,
    includeTransactions,
    month,
    onDownloaded,
    router,
    summaryEmpty,
    tz,
    type,
    year,
  ]);

  /* ---------------------------------------------------------------------- */
  /* Selection handlers (each cancels an in-flight export and clears errors) */
  /* ---------------------------------------------------------------------- */

  function resetForSelectionChange() {
    cancelInFlight();
    setError(null);
  }

  function handleTypeChange(nextType: ReportExportType) {
    if (nextType === type) return;
    resetForSelectionChange();
    setSummary(INITIAL_SUMMARY);
    setType(nextType);
    setIncludeTransactions(nextType === "monthly");
    if (nextType === "monthly") {
      if (kind === "summary") setKind("transactions");
      if (year === currentYear && month > currentMonth) setMonth(currentMonth);
    }
  }

  function handleMonthChange(nextMonth: number) {
    if (
      !Number.isInteger(nextMonth) ||
      nextMonth < 1 ||
      nextMonth > 12 ||
      nextMonth === month
    ) {
      return;
    }
    if (year === currentYear && nextMonth > currentMonth) return;
    resetForSelectionChange();
    setSummary(INITIAL_SUMMARY);
    setMonth(nextMonth);
  }

  function handleYearChange(nextYear: number) {
    if (!years.includes(nextYear) || nextYear === year) return;
    resetForSelectionChange();
    setSummary(INITIAL_SUMMARY);
    setYear(nextYear);
    // Re-validate the month: a future month in the current year falls back to now.
    if (nextYear === currentYear && month > currentMonth) {
      setMonth(currentMonth);
    }
  }

  function handleFormatChange(nextFormat: ReportExportFormat) {
    if (nextFormat === format) return;
    resetForSelectionChange();
    setFormat(nextFormat);
    if (nextFormat === "csv" && type === "monthly" && kind === "summary") {
      setKind("transactions");
    }
  }

  function handleIncludeTransactionsChange(checked: boolean) {
    resetForSelectionChange();
    setIncludeTransactions(checked);
  }

  function handleKindChange(nextKind: ReportExportKind) {
    if (nextKind === effectiveKind) return;
    if (nextKind === "summary" && type === "monthly") return;
    resetForSelectionChange();
    setKind(nextKind);
  }

  /* ---------------------------------------------------------------------- */
  /* Form submission & keyboard                                              */
  /* ---------------------------------------------------------------------- */

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runExport();
  }

  function handleFormKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (
      event.key !== "Enter" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    const target = event.target;
    // Action buttons (Close, Cancel, Retry, the primary submit button) handle
    // Enter natively. Segmented-control radios are buttons too, but Enter in a
    // form should trigger the primary action rather than re-click the segment.
    if (
      target instanceof HTMLButtonElement &&
      target.getAttribute("role") !== "radio"
    ) {
      return;
    }
    if (target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    if (!submitDisabled) void runExport();
  }

  function handleFocusCapture() {
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      const active = document.activeElement;
      if (active instanceof HTMLElement && dialogRef.current?.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      }
    }, 250);
  }

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ids.title}
      aria-busy={working || undefined}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) requestClose();
      }}
      className={cn(
        // Mobile: full-width bottom sheet anchored to the bottom edge.
        "fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[90dvh] flex-col overflow-hidden rounded-t-card rounded-b-none border-x border-t border-line bg-surface p-0 text-ink shadow-dialog",
        "open:flex",
        // Desktop/tablet: compact centered dialog with a fixed content height
        // (400–460px) so CSV options scroll inside the body instead of making
        // the dialog grow. The max-height still wins on very short viewports.
        "sm:inset-0 sm:m-auto sm:h-[460px] sm:max-h-[min(85vh,600px)] sm:w-[min(480px,calc(100vw-2rem))] sm:max-w-none sm:rounded-card sm:border",
        "backdrop:bg-overlay",
        closing
          ? "animate-sheet-out backdrop:animate-fade-out sm:animate-dialog-out"
          : "animate-sheet-in backdrop:animate-fade-in sm:animate-dialog-in",
        "motion-reduce:animate-none",
      )}
    >
      <div
        aria-hidden="true"
        className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden"
      />

      <form
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        onFocusCapture={handleFocusCapture}
        className="flex min-h-0 flex-auto flex-col"
      >
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {announcement}
        </p>

        {/* Header: title + close only, no subtitle and no divider */}
        <header className="flex shrink-0 items-center justify-between gap-3 px-5 pt-2 sm:px-6 sm:pt-5">
          <h2
            id={ids.title}
            className="min-w-0 text-base font-semibold leading-6 tracking-tight text-ink sm:text-[17px]"
          >
            Export report
          </h2>
          <button
            type="button"
            onClick={requestClose}
            disabled={closing}
            aria-label="Close"
            className="focus-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink disabled:opacity-50 sm:size-8"
          >
            <X className="size-[18px]" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="flex min-h-0 flex-auto flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-3 pt-3 sm:px-6 sm:pb-2 sm:pt-2">
          {/* Report type */}
          <div className="shrink-0">
            <p id={ids.typeLabel} className={fieldLabelClassName}>
              Report type
            </p>
            <SegmentedControl
              id={ids.typeGroup}
              value={type}
              options={REPORT_TYPE_OPTIONS}
              onChange={handleTypeChange}
              ariaLabel="Report type"
              labelledBy={ids.typeLabel}
              describedBy={errorDescribedBy}
              disabled={closing}
              mobileTall
              className="mt-1 w-full"
            />
          </div>

          {/* Period */}
          <div
            role="group"
            aria-labelledby={ids.periodLabel}
            className="shrink-0"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p id={ids.periodLabel} className={fieldLabelClassName}>
                Period
              </p>
              {isMonthToDate ? (
                <span className="text-xs text-ink-secondary">Month to date</span>
              ) : isYearToDate ? (
                <span className="text-xs text-ink-secondary">Year to date</span>
              ) : null}
            </div>
            <div
              className={cn(
                "mt-1 grid gap-3",
                type === "monthly" && "grid-cols-1 sm:grid-cols-2",
              )}
            >
              {type === "monthly" ? (
                <div className="min-w-0">
                  <label htmlFor={ids.month} className={subLabelClassName}>
                    Month
                  </label>
                  <NativeSelect
                    id={ids.month}
                    name="month"
                    value={month}
                    disabled={closing}
                    aria-describedby={errorDescribedBy}
                    wrapperClassName="mt-0.5"
                    className="sm:h-10"
                    onChange={(event) =>
                      handleMonthChange(Number(event.target.value))
                    }
                  >
                    {MONTH_NUMBERS.map((value) => (
                      <option
                        key={value}
                        value={value}
                        disabled={year === currentYear && value > currentMonth}
                      >
                        {formatMonthName(value)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}
              <div className="min-w-0">
                <label htmlFor={ids.year} className={subLabelClassName}>
                  Year
                </label>
                <NativeSelect
                  id={ids.year}
                  name="year"
                  value={year}
                  disabled={closing}
                  aria-describedby={errorDescribedBy}
                  wrapperClassName="mt-0.5"
                  className="sm:h-10"
                  onChange={(event) =>
                    handleYearChange(Number(event.target.value))
                  }
                >
                  {years.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
          </div>

          {/* Format */}
          <div className="shrink-0">
            <p id={ids.formatLabel} className={fieldLabelClassName}>
              Format
            </p>
            <SegmentedControl
              id={ids.formatGroup}
              value={format}
              options={FORMAT_OPTIONS}
              onChange={handleFormatChange}
              ariaLabel="Format"
              labelledBy={ids.formatLabel}
              describedBy={errorDescribedBy}
              disabled={closing}
              mobileTall
              className="mt-1 w-full"
            />
          </div>

          {/* Options */}
          <div className="shrink-0">
            <p className={fieldLabelClassName}>Options</p>
            {format === "pdf" ? (
              <label className="mt-1.5 flex min-h-11 cursor-pointer items-center gap-2.5 sm:min-h-7">
                <input
                  type="checkbox"
                  checked={includeTransactions}
                  disabled={closing}
                  onChange={(event) =>
                    handleIncludeTransactionsChange(event.target.checked)
                  }
                  aria-describedby={errorDescribedBy}
                  className="focus-ring size-4 shrink-0 accent-brand-strong"
                />
                <span className="text-sm text-ink">
                  Include transaction list
                </span>
              </label>
            ) : (
              <div
                role="radiogroup"
                aria-labelledby={ids.kindLabel}
                aria-describedby={errorDescribedBy}
                className="mt-1.5"
              >
                <p id={ids.kindLabel} className={subLabelClassName}>
                  What to export
                </p>
                <div className="mt-1">
                  {KIND_OPTIONS.map((option) => {
                    const showHint =
                      option.value === "summary" && type === "monthly";
                    const disabled = closing || showHint;
                    const checked = effectiveKind === option.value;
                    const hintId = `${ids.kind}-${option.value}-hint`;
                    const describedBy =
                      [
                        errorDescribedBy,
                        showHint ? hintId : undefined,
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined;

                    return (
                      <label
                        key={option.value}
                        className={cn(
                          "flex min-h-11 items-center gap-2.5 sm:min-h-8",
                          disabled ? "cursor-not-allowed" : "cursor-pointer",
                        )}
                      >
                        <input
                          type="radio"
                          name={ids.kind}
                          value={option.value}
                          checked={checked}
                          disabled={disabled}
                          onChange={() => handleKindChange(option.value)}
                          aria-describedby={describedBy}
                          className="focus-ring size-4 shrink-0 accent-brand-strong disabled:cursor-not-allowed"
                        />
                        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
                          <span
                            className={
                              disabled ? "text-ink-secondary" : "text-ink"
                            }
                          >
                            {option.label}
                          </span>
                          {showHint ? (
                            <span
                              id={hintId}
                              className="text-xs text-ink-secondary"
                            >
                              Yearly reports only
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Inline error banner */}
        {error ? (
          <div className="shrink-0 px-5 pb-3 sm:px-6">
            <div
              id={ids.error}
              role="alert"
              className="flex items-start gap-2.5 rounded-input border border-expense-strong/25 bg-expense-soft px-3 py-2.5 text-[13px] leading-snug text-expense-strong"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{error.message}</p>
                {error.helper ? (
                  <p className="mt-1 text-ink-secondary">{error.helper}</p>
                ) : null}
                {error.retryable ? (
                  <button
                    type="button"
                    onClick={() => void runExport()}
                    disabled={working || closing || summaryEmpty}
                    className="focus-ring -ml-2 mt-1 inline-flex h-11 items-center rounded-md px-2 text-[13px] font-semibold underline underline-offset-2 hover:bg-surface/60 disabled:cursor-not-allowed disabled:opacity-60 sm:h-8"
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Status line directly above the footer */}
        <div className="flex min-h-5 shrink-0 items-center gap-2 px-5 pb-3 text-[13px] leading-5 text-ink-secondary sm:px-6 sm:pb-2">
          {working ? (
            <>
              <Spinner className="size-3.5 shrink-0" />
              <span>{slow ? SLOW_MESSAGE : PREPARING_MESSAGE}</span>
            </>
          ) : summaryLoading ? (
            <Skeleton className="h-3.5 w-44 max-w-full" />
          ) : summaryTotal !== null ? (
            summaryTotal === 0 ? (
              <span>{REPORT_EXPORT_NO_DATA_MESSAGE}</span>
            ) : (
              <span className="tabular-nums">
                {periodLabel} · {summaryTotal}{" "}
                {summaryTotal === 1 ? "transaction" : "transactions"}
              </span>
            )
          ) : null}
        </div>

        {/* Pinned footer */}
        <footer className="grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex sm:justify-end sm:px-6 sm:pb-3">
          <Button
            variant="secondary"
            onClick={requestClose}
            disabled={closing}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <button
            type="submit"
            disabled={submitDisabled}
            aria-describedby={errorDescribedBy}
            className={cn(
              "focus-ring inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control px-4 text-sm font-medium transition-colors duration-150 sm:h-10 sm:w-auto sm:min-w-[132px]",
              submitDisabled
                ? "cursor-not-allowed bg-line text-ink-secondary"
                : "bg-brand-strong text-on-brand hover:bg-brand-strong-hover",
            )}
          >
            {working ? <Spinner className="size-4" /> : null}
            {primaryLabel}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
