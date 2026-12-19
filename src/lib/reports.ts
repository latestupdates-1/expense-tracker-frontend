import { MINUS_SIGN } from "@/lib/currency";
import { getAvailableYears } from "@/lib/data/dashboard";
import {
  formatMonthYear,
  formatTransactionDate,
  formatTransactionDateShort,
  toDateInputValue,
} from "@/lib/date";

/**
 * Reports page period model, URL serialization and integer money helpers.
 *
 * One `ReportFilters` object drives both cards:
 *   - `year` selects the yearly overview (current year + previous four).
 *   - `categoryPeriod` selects the spending-by-category range. In its default
 *     `{ mode: "year" }` state it follows the selected year; month, presets and
 *     custom ranges are independent of the year selector.
 *
 * URL parameters (documented in the README):
 *   year    selected year (omitted for the current year)
 *   period  month | this-month | last-month | last-3-months | all-time | custom
 *           (omitted for the default year mode)
 *   month   YYYY-MM for `period=month`
 *   from/to YYYY-MM-DD inclusive local calendar dates for `period=custom`
 *
 * Missing or invalid values fall back to the defaults without errors.
 */

export type CategoryPeriodPresetId =
  | "thisMonth"
  | "lastMonth"
  | "last3Months"
  | "allTime";

export type CategoryPeriod =
  | { mode: "year" }
  | { mode: "month"; year: number; month: number }
  | { mode: "preset"; id: CategoryPeriodPresetId }
  | { mode: "custom"; from: string; to: string };

export interface ReportFilters {
  year: number;
  categoryPeriod: CategoryPeriod;
}

export interface ReportDateRange {
  /** Inclusive local calendar date (`YYYY-MM-DD`); empty for all time. */
  startDate: string;
  /** Inclusive local calendar date (`YYYY-MM-DD`); empty for all time. */
  endDate: string;
}

/** Preset shape shared with `DateRangeFilter` / `DateRangePanel`. */
export interface ReportPeriodPreset {
  key: string;
  label: string;
  from: string;
  to: string;
}

export interface ChartMonthSelection {
  year: number;
  month: number;
}

const CATEGORY_PERIOD_PRESET_LABELS: Record<CategoryPeriodPresetId, string> = {
  thisMonth: "This month",
  lastMonth: "Last month",
  last3Months: "Last 3 months",
  allTime: "All time",
};

const PRESET_URL_VALUES: Record<CategoryPeriodPresetId, string> = {
  thisMonth: "this-month",
  lastMonth: "last-month",
  last3Months: "last-3-months",
  allTime: "all-time",
};

const URL_TO_PRESET: Record<string, CategoryPeriodPresetId> = {
  "this-month": "thisMonth",
  "last-month": "lastMonth",
  "last-3-months": "last3Months",
  "all-time": "allTime",
};

function isPresetId(value: string): value is CategoryPeriodPresetId {
  return Object.prototype.hasOwnProperty.call(CATEGORY_PERIOD_PRESET_LABELS, value);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function monthStartValue(year: number, month: number): string {
  return `${year}-${pad2(month)}-01`;
}

/** Last calendar day of a month (`month` is 1–12, leap years included). */
function monthEndValue(year: number, month: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${pad2(month)}-${pad2(lastDay)}`;
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseDateParam(value: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  return isValidIsoDate(trimmed) ? trimmed : "";
}

/* -------------------------------------------------------------------------- */
/* Period ranges (local calendar dates, inclusive)                            */
/* -------------------------------------------------------------------------- */

/** Whole selected year: Jan 1 – today for the current year, else Jan 1 – Dec 31. */
export function getYearModeRange(year: number, now: Date): ReportDateRange {
  const startDate = monthStartValue(year, 1);
  if (year === now.getFullYear()) {
    return { startDate, endDate: toDateInputValue(now) };
  }
  return { startDate, endDate: `${year}-12-31` };
}

/**
 * First through last day of a month (leap years handled). For the current
 * month the range runs through today, matching the other local presets.
 */
export function getMonthPeriodRange(
  year: number,
  month: number,
  now: Date,
): ReportDateRange {
  const startDate = monthStartValue(year, month);
  if (year === now.getFullYear() && month === now.getMonth() + 1) {
    return { startDate, endDate: toDateInputValue(now) };
  }
  return { startDate, endDate: monthEndValue(year, month) };
}

/**
 * Preset ranges in the user's local timezone:
 *   - This month:     first day of the current month through today
 *   - Last month:     first through last day of the previous month
 *   - Last 3 months:  first day of the month two months back through today
 *   - All time:       no bounds
 */
export function getPresetPeriodRange(
  id: CategoryPeriodPresetId,
  now: Date,
): ReportDateRange {
  const today = toDateInputValue(now);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  switch (id) {
    case "thisMonth":
      return {
        startDate: monthStartValue(currentYear, currentMonth),
        endDate: today,
      };
    case "lastMonth": {
      const lastMonth = new Date(currentYear, now.getMonth() - 1, 1);
      const year = lastMonth.getFullYear();
      const month = lastMonth.getMonth() + 1;
      return { startDate: monthStartValue(year, month), endDate: monthEndValue(year, month) };
    }
    case "last3Months": {
      const start = new Date(currentYear, now.getMonth() - 2, 1);
      return {
        startDate: monthStartValue(start.getFullYear(), start.getMonth() + 1),
        endDate: today,
      };
    }
    case "allTime":
      return { startDate: "", endDate: "" };
  }
}

/** Inclusive local dates for the active category period. */
export function getCategoryPeriodRange(
  period: CategoryPeriod,
  selectedYear: number,
  now: Date,
): ReportDateRange {
  switch (period.mode) {
    case "year":
      return getYearModeRange(selectedYear, now);
    case "month":
      return getMonthPeriodRange(period.year, period.month, now);
    case "preset":
      return getPresetPeriodRange(period.id, now);
    case "custom":
      return { startDate: period.from, endDate: period.to };
  }
}

/** Preset options for the category period filter (desktop popover + mobile sheet). */
export function getCategoryPeriodPresets(
  year: number,
  now: Date,
): ReportPeriodPreset[] {
  const selectedYear = getYearModeRange(year, now);
  const thisMonth = getPresetPeriodRange("thisMonth", now);
  const lastMonth = getPresetPeriodRange("lastMonth", now);
  const last3Months = getPresetPeriodRange("last3Months", now);

  return [
    {
      key: "year",
      label: `Selected year (${year})`,
      from: selectedYear.startDate,
      to: selectedYear.endDate,
    },
    {
      key: "thisMonth",
      label: CATEGORY_PERIOD_PRESET_LABELS.thisMonth,
      from: thisMonth.startDate,
      to: thisMonth.endDate,
    },
    {
      key: "lastMonth",
      label: CATEGORY_PERIOD_PRESET_LABELS.lastMonth,
      from: lastMonth.startDate,
      to: lastMonth.endDate,
    },
    {
      key: "last3Months",
      label: CATEGORY_PERIOD_PRESET_LABELS.last3Months,
      from: last3Months.startDate,
      to: last3Months.endDate,
    },
    {
      key: "allTime",
      label: CATEGORY_PERIOD_PRESET_LABELS.allTime,
      from: "",
      to: "",
    },
  ];
}

/** Maps a preset key from the filter UI to the shared period state. */
export function categoryPeriodFromPresetKey(key: string): CategoryPeriod | null {
  if (key === "year") return { mode: "year" };
  if (isPresetId(key)) return { mode: "preset", id: key };
  return null;
}

/** Preset key highlighted in the filter for the active period, or null for month/custom. */
export function getActiveCategoryPeriodPresetKey(
  period: CategoryPeriod,
): string | null {
  if (period.mode === "year") return "year";
  if (period.mode === "preset") return period.id;
  return null;
}

/** True when the period is the default `{ mode: "year" }`. */
export function isDefaultCategoryPeriod(period: CategoryPeriod): boolean {
  return period.mode === "year";
}

/* -------------------------------------------------------------------------- */
/* Labels                                                                      */
/* -------------------------------------------------------------------------- */

/** "Jan 1 – Dec 31, 2026", "Dec 1 – Dec 18, 2026", "Dec 1, 2026" or "All time". */
export function formatReportDateRangeLabel(from: string, to: string): string {
  if (!from && !to) return "All time";
  if (from && !to) return `From ${formatTransactionDate(from)}`;
  if (!from && to) return `Until ${formatTransactionDate(to)}`;
  if (from === to) return formatTransactionDate(from);
  const fromYear = from.slice(0, 4);
  const toYear = to.slice(0, 4);
  if (fromYear === toYear) {
    return `${formatTransactionDateShort(from)} – ${formatTransactionDateShort(to)}, ${toYear}`;
  }
  return `${formatTransactionDate(from)} – ${formatTransactionDate(to)}`;
}

/**
 * Subtitle for the spending-by-category card and the polite live-region
 * announcement: exact period text such as "Jan 1 – Dec 31, 2026" or
 * "March 2026".
 */
export function formatCategoryPeriodSubtitle(
  period: CategoryPeriod,
  selectedYear: number,
  now: Date,
): string {
  if (period.mode === "month") {
    return formatMonthYear(period.month, period.year);
  }
  const { startDate, endDate } = getCategoryPeriodRange(period, selectedYear, now);
  return formatReportDateRangeLabel(startDate, endDate);
}

/** Label shown on the category period trigger button. */
export function formatCategoryPeriodTriggerLabel(
  period: CategoryPeriod,
  selectedYear: number,
  now: Date,
): string {
  switch (period.mode) {
    case "year":
      return `Selected year (${selectedYear})`;
    case "month":
      return formatMonthYear(period.month, period.year);
    case "preset":
      return CATEGORY_PERIOD_PRESET_LABELS[period.id];
    case "custom": {
      const { startDate, endDate } = getCategoryPeriodRange(period, selectedYear, now);
      return formatReportDateRangeLabel(startDate, endDate);
    }
  }
}

/** Accessible announcement when the category period changes. */
export function formatCategoryPeriodAnnouncement(
  filters: ReportFilters,
  now: Date,
): string {
  const subtitle = formatCategoryPeriodSubtitle(
    filters.categoryPeriod,
    filters.year,
    now,
  );
  return `Showing spending for ${subtitle}`;
}

/** Chip label for a clicked-month period, e.g. "Showing: March 2026". */
export function formatSelectedMonthChip(selection: ChartMonthSelection): string {
  return `Showing: ${formatMonthYear(selection.month, selection.year)}`;
}

/* -------------------------------------------------------------------------- */
/* URL serialization                                                           */
/* -------------------------------------------------------------------------- */

export function parseReportFilters(
  search: string,
  now: Date = new Date(),
): ReportFilters {
  const params = new URLSearchParams(search);
  const years = getAvailableYears(now);
  const currentYear = years[0];
  const currentMonth = now.getMonth() + 1;

  const rawYear = Number(params.get("year"));
  const year =
    Number.isInteger(rawYear) && years.includes(rawYear) ? rawYear : currentYear;

  const rawPeriod = params.get("period")?.trim().toLowerCase() ?? "";

  if (rawPeriod === "month") {
    const rawMonth = params.get("month")?.trim() ?? "";
    const match = /^(\d{4})-(\d{2})$/.exec(rawMonth);
    if (match) {
      const monthYear = Number(match[1]);
      const month = Number(match[2]);
      const validYear = years.includes(monthYear);
      const validMonth = month >= 1 && month <= 12;
      const elapsed =
        monthYear < currentYear ||
        (monthYear === currentYear && month <= currentMonth);
      // Month mode follows the selected year; inconsistent URLs fall back.
      if (validYear && validMonth && elapsed && monthYear === year) {
        return { year, categoryPeriod: { mode: "month", year: monthYear, month } };
      }
    }
    return { year, categoryPeriod: { mode: "year" } };
  }

  if (rawPeriod === "custom") {
    const from = parseDateParam(params.get("from"));
    const to = parseDateParam(params.get("to"));
    if (from && to && from <= to) {
      return { year, categoryPeriod: { mode: "custom", from, to } };
    }
    return { year, categoryPeriod: { mode: "year" } };
  }

  const presetId = URL_TO_PRESET[rawPeriod];
  if (presetId) {
    return { year, categoryPeriod: { mode: "preset", id: presetId } };
  }

  // Missing, "year" or unrecognized period values use the default year mode.
  return { year, categoryPeriod: { mode: "year" } };
}

export function areCategoryPeriodsEqual(
  a: CategoryPeriod,
  b: CategoryPeriod,
): boolean {
  if (a.mode !== b.mode) return false;
  switch (a.mode) {
    case "year":
      return true;
    case "month":
      return b.mode === "month" && a.year === b.year && a.month === b.month;
    case "preset":
      return b.mode === "preset" && a.id === b.id;
    case "custom":
      return b.mode === "custom" && a.from === b.from && a.to === b.to;
  }
}

export function areReportFiltersEqual(
  a: ReportFilters,
  b: ReportFilters,
): boolean {
  return (
    a.year === b.year &&
    areCategoryPeriodsEqual(a.categoryPeriod, b.categoryPeriod)
  );
}

/**
 * Serializes applied filters into shareable URL query parameters. The current
 * year and the default `{ mode: "year" }` period are omitted.
 */
export function buildReportSearchParams(
  filters: ReportFilters,
  currentYear: number,
): string {
  const params = new URLSearchParams();
  if (filters.year !== currentYear) params.set("year", String(filters.year));

  const period = filters.categoryPeriod;
  switch (period.mode) {
    case "year":
      break;
    case "month":
      params.set("period", "month");
      params.set("month", `${period.year}-${pad2(period.month)}`);
      break;
    case "preset":
      params.set("period", PRESET_URL_VALUES[period.id]);
      break;
    case "custom":
      params.set("period", "custom");
      params.set("from", period.from);
      params.set("to", period.to);
      break;
  }
  return params.toString();
}

/* -------------------------------------------------------------------------- */
/* Transactions link                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Builds the Transactions page link for a categorized expense row using the
 * same `category`, `type`, `from` and `to` parameters that page reads.
 * `from`/`to` are omitted for All time (empty range).
 */
export function buildCategoryTransactionsHref(
  categoryId: string,
  range: ReportDateRange,
): string {
  const params = new URLSearchParams();
  params.set("category", categoryId);
  params.set("type", "expense");
  if (range.startDate && range.endDate) {
    params.set("from", range.startDate);
    params.set("to", range.endDate);
  }
  return `/transactions?${params.toString()}`;
}

/* -------------------------------------------------------------------------- */
/* Integer money helpers (BigInt minor units)                                  */
/* -------------------------------------------------------------------------- */

function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) return 0n;
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const rounded = (absolute * 2n + denominator) / (2n * denominator);
  return negative ? -rounded : rounded;
}

/** Average of a non-negative total across `count` months, rounded half up. */
export function averageMinorUnits(total: bigint, count: number): bigint {
  if (count <= 0) return 0n;
  return divideRoundHalfUp(total, BigInt(count));
}

/**
 * Savings rate in tenths of a percent (e.g. `980n` → 98.0%) computed in
 * integer arithmetic; `null` when there is no income.
 */
export function getSavingsRateTenths(
  incomeMinor: bigint,
  expensesMinor: bigint,
): bigint | null {
  if (incomeMinor <= 0n) return null;
  const net = incomeMinor - expensesMinor;
  return divideRoundHalfUp(net * 1000n, incomeMinor);
}

/** Formats tenths of a percent with one decimal and a real minus sign. */
export function formatSavingsRate(tenths: bigint): string {
  const negative = tenths < 0n;
  const absolute = negative ? -tenths : tenths;
  const whole = absolute / 10n;
  const fraction = absolute % 10n;
  return `${negative ? MINUS_SIGN : ""}${whole}.${fraction}%`;
}

export interface CategoryShare {
  /** Visual bar width percent, clamped 0–100 with a 2% floor when non-zero. */
  widthPercent: number;
  /** Display label: "<1%", "60%", "12.5%" or "0%". */
  label: string;
}

/**
 * Share of total expenses computed from integer minor units. A non-zero
 * category always gets at least a 2% wide bar; values below 1% show "<1%".
 */
export function getCategoryShareFromMinor(
  amountMinor: bigint,
  totalMinor: bigint,
): CategoryShare {
  if (amountMinor <= 0n || totalMinor <= 0n) {
    return { widthPercent: 0, label: "0%" };
  }
  const clamped = amountMinor > totalMinor ? totalMinor : amountMinor;
  // Percentage in tenths of a percent, rounded half up, in integer arithmetic.
  const tenths = (clamped * 2000n + totalMinor) / (2n * totalMinor);
  const belowOnePercent = clamped * 100n < totalMinor;

  let label: string;
  if (belowOnePercent) {
    label = "<1%";
  } else {
    const whole = tenths / 10n;
    const fraction = tenths % 10n;
    label = fraction === 0n ? `${whole}%` : `${whole}.${fraction}%`;
  }

  const widthPercent = Math.max(2, Math.min(100, Number(tenths) / 10));
  return { widthPercent, label };
}

/* -------------------------------------------------------------------------- */
/* Category donut and list palette / segmentation                             */
/* -------------------------------------------------------------------------- */

/** Number of categories with their own donut slice and palette color. */
export const CATEGORY_DONUT_TOP_COUNT = 5;

/** Merged slice name for every category ranked below the top five. */
export const REMAINING_CATEGORIES_LABEL = "Remaining categories";

/**
 * Single category palette shared by the donut slices, row dots and row bars.
 * Five muted slice colors followed by the neutral used for "Remaining
 * categories" (and every row ranked below the top five). The actual color
 * values live once as tokens in `globals.css` (`--color-chart-category-1..5`
 * and `--color-chart-remaining`); neither the income green nor the expense red
 * is reused here.
 */
export const chartCategoryPalette = [
  "var(--color-chart-category-1)",
  "var(--color-chart-category-2)",
  "var(--color-chart-category-3)",
  "var(--color-chart-category-4)",
  "var(--color-chart-category-5)",
  "var(--color-chart-remaining)",
] as const;

/** Neutral color for the "Remaining categories" slice and lower-ranked rows. */
export const CHART_REMAINING_COLOR =
  chartCategoryPalette[CATEGORY_DONUT_TOP_COUNT];

/**
 * Shared color for a category at `rank` (0-based). The top five use their own
 * palette entry; everything below uses the neutral "Remaining" color.
 */
export function getCategoryChartColor(rank: number): string {
  const index = Math.max(0, Math.min(rank, CATEGORY_DONUT_TOP_COUNT));
  return chartCategoryPalette[index];
}

/**
 * Highlight segment a category at `rank` belongs to: its own slice index for
 * the top five, or the "Remaining categories" slice index (5) below that.
 */
export function getCategorySegmentIndex(rank: number): number {
  return Math.max(0, Math.min(rank, CATEGORY_DONUT_TOP_COUNT));
}

export interface CategoryDonutSource {
  /** Category ID, or `null` for uncategorized expenses. */
  categoryId: string | null;
  categoryName: string;
  amountMinor: bigint;
}

export interface CategoryDonutSlice {
  /** Stable key: category ID, `"uncategorized"` or `"remaining"`. */
  key: string;
  label: string;
  amountMinor: bigint;
  /** Share from integer minor units (same helper as the list rows). */
  share: CategoryShare;
  color: string;
  /** Zero-based category rank for individual slices; `null` for remaining. */
  rank: number | null;
  isRemaining: boolean;
  categoryId: string | null;
}

/**
 * Builds the donut slices from categories already ordered by the API (amount
 * descending, then name). The top five categories each get a slice and their
 * palette color; the rest merge into one neutral "Remaining categories" slice.
 * Returns an empty array when fewer than two categories exist, in which case
 * the donut is hidden and only the list is shown. Shares are computed from
 * integer minor units, never from the API's rounded `percentage`.
 */
export function buildCategoryDonutSlices(
  categories: ReadonlyArray<CategoryDonutSource>,
  totalMinor: bigint,
): CategoryDonutSlice[] {
  if (categories.length < 2) return [];

  const top = categories.slice(0, CATEGORY_DONUT_TOP_COUNT);
  const rest = categories.slice(CATEGORY_DONUT_TOP_COUNT);

  const slices: CategoryDonutSlice[] = top.map((category, rank) => ({
    key: category.categoryId ?? "uncategorized",
    label: category.categoryName,
    amountMinor: category.amountMinor,
    share: getCategoryShareFromMinor(category.amountMinor, totalMinor),
    color: getCategoryChartColor(rank),
    rank,
    isRemaining: false,
    categoryId: category.categoryId,
  }));

  if (rest.length > 0) {
    const remainingMinor = rest.reduce(
      (sum, category) => sum + category.amountMinor,
      0n,
    );
    slices.push({
      key: "remaining",
      label: REMAINING_CATEGORIES_LABEL,
      amountMinor: remainingMinor,
      share: getCategoryShareFromMinor(remainingMinor, totalMinor),
      color: CHART_REMAINING_COLOR,
      rank: null,
      isRemaining: true,
      categoryId: null,
    });
  }

  return slices;
}
