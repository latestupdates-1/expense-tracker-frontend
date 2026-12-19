import type {
  ListTransactionsQuery,
  TransactionCategory,
  TransactionSortBy,
  TransactionSortOrder,
  TransactionType,
} from "@/lib/api/types";
import {
  formatTransactionDate,
  formatTransactionDateShort,
  toDateInputValue,
} from "@/lib/date";

/**
 * Transactions page filter model, URL serialization and date presets.
 *
 * URL parameters (documented in the README):
 *   q        description search
 *   type     income | expense
 *   category category id (UUID)
 *   from/to  inclusive local calendar dates (YYYY-MM-DD)
 *   sort     newest | oldest | recent   (default: newest)
 *   page     1-based page number        (default: 1)
 *   limit    10 | 20 | 50 | 100         (default: 10)
 *
 * Missing or invalid values fall back to the defaults without errors.
 */

/** Backend caps `limit` at 100; these are the page sizes the UI offers. */
export const TRANSACTION_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
export type TransactionPageSize = (typeof TRANSACTION_PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_TRANSACTION_PAGE_SIZE: TransactionPageSize = 10;
/** Matches the backend `search` max length (description max length). */
export const TRANSACTION_SEARCH_MAX_LENGTH = 255;

export type TransactionSortOption = "newest" | "oldest" | "recent";

export const TRANSACTION_SORT_OPTIONS: ReadonlyArray<{
  value: TransactionSortOption;
  label: string;
}> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "recent", label: "Recently added" },
];

export interface TransactionFilters {
  search: string;
  type: "" | TransactionType;
  categoryId: string;
  startDate: string;
  endDate: string;
  sort: TransactionSortOption;
  page: number;
  limit: TransactionPageSize;
}

export const DEFAULT_TRANSACTION_FILTERS: TransactionFilters = {
  search: "",
  type: "",
  categoryId: "",
  startDate: "",
  endDate: "",
  sort: "newest",
  page: 1,
  limit: DEFAULT_TRANSACTION_PAGE_SIZE,
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SORT_QUERY: Record<
  TransactionSortOption,
  { sortBy: TransactionSortBy; sortOrder: TransactionSortOrder }
> = {
  newest: { sortBy: "transactionDate", sortOrder: "desc" },
  oldest: { sortBy: "transactionDate", sortOrder: "asc" },
  recent: { sortBy: "createdAt", sortOrder: "desc" },
};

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

function parseTypeParam(value: string | null): "" | TransactionType {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "income") return "INCOME";
  if (normalized === "expense") return "EXPENSE";
  return "";
}

function parseSortParam(value: string | null): TransactionSortOption {
  const normalized = value?.trim().toLowerCase();
  return TRANSACTION_SORT_OPTIONS.some((option) => option.value === normalized)
    ? (normalized as TransactionSortOption)
    : DEFAULT_TRANSACTION_FILTERS.sort;
}

/** Reads and validates filters from a location search string; invalid values are ignored. */
export function parseTransactionFilters(search: string): TransactionFilters {
  const params = new URLSearchParams(search);

  const rawSearch = params.get("q")?.trim() ?? "";
  const searchValue = rawSearch.slice(0, TRANSACTION_SEARCH_MAX_LENGTH);

  const type = parseTypeParam(params.get("type"));

  const rawCategory = params.get("category")?.trim() ?? "";
  // Category IDs are canonical lowercase UUIDs from the API.
  const categoryId = UUID_PATTERN.test(rawCategory) ? rawCategory.toLowerCase() : "";

  // A date range requires both valid bounds in ascending order; anything else
  // falls back to "all time" instead of sending an invalid range to the API.
  const rawFrom = parseDateParam(params.get("from"));
  const rawTo = parseDateParam(params.get("to"));
  const hasValidRange = rawFrom !== "" && rawTo !== "" && rawFrom <= rawTo;

  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawLimit = Number(params.get("limit"));
  const limit = (TRANSACTION_PAGE_SIZE_OPTIONS as readonly number[]).includes(rawLimit)
    ? (rawLimit as TransactionPageSize)
    : DEFAULT_TRANSACTION_PAGE_SIZE;

  return {
    search: searchValue,
    type,
    categoryId,
    startDate: hasValidRange ? rawFrom : "",
    endDate: hasValidRange ? rawTo : "",
    sort: parseSortParam(params.get("sort")),
    page,
    limit,
  };
}

/** Serializes applied filters into shareable URL query parameters. */
export function buildTransactionSearchParams(filters: TransactionFilters): string {
  const params = new URLSearchParams();
  if (filters.search) params.set("q", filters.search);
  if (filters.type) params.set("type", filters.type.toLowerCase());
  if (filters.categoryId) params.set("category", filters.categoryId);
  if (filters.startDate && filters.endDate) {
    params.set("from", filters.startDate);
    params.set("to", filters.endDate);
  }
  if (filters.sort !== DEFAULT_TRANSACTION_FILTERS.sort) {
    params.set("sort", filters.sort);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.limit !== DEFAULT_TRANSACTION_FILTERS.limit) {
    params.set("limit", String(filters.limit));
  }
  return params.toString();
}

export function areTransactionFiltersEqual(
  a: TransactionFilters,
  b: TransactionFilters,
): boolean {
  return (
    a.search === b.search &&
    a.type === b.type &&
    a.categoryId === b.categoryId &&
    a.startDate === b.startDate &&
    a.endDate === b.endDate &&
    a.sort === b.sort &&
    a.page === b.page &&
    a.limit === b.limit
  );
}

/** Maps the UI filter state to the backend list query. */
export function buildListTransactionsQuery(
  filters: TransactionFilters,
): ListTransactionsQuery {
  const { sortBy, sortOrder } = SORT_QUERY[filters.sort];
  return {
    search: filters.search || undefined,
    type: filters.type || undefined,
    categoryId: filters.categoryId || undefined,
    startDate: filters.startDate || undefined,
    endDate: filters.endDate || undefined,
    page: filters.page,
    limit: filters.limit,
    sortBy,
    sortOrder,
  };
}

/**
 * True when at least one filter that narrows the result set is applied.
 * Sorting alone does not narrow results, so an empty list with only a
 * non-default sort is still "no transactions yet" rather than "no matches".
 */
export function hasTransactionFilterCriteria(filters: TransactionFilters): boolean {
  return Boolean(
    filters.search ||
      filters.type ||
      filters.categoryId ||
      filters.startDate ||
      filters.endDate,
  );
}

/* -------------------------------------------------------------------------- */
/* Date presets (local calendar dates, inclusive)                             */
/* -------------------------------------------------------------------------- */

export type TransactionDatePresetKey =
  | "today"
  | "last7"
  | "last30"
  | "thisMonth"
  | "lastMonth"
  | "thisYear"
  | "allTime";

export interface TransactionDatePreset {
  key: TransactionDatePresetKey;
  label: string;
  from: string;
  to: string;
}

function addLocalDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Builds the preset ranges in the user's local timezone. Ranges are inclusive
 * `YYYY-MM-DD` calendar dates; "All time" clears the range (both empty).
 */
export function getTransactionDatePresets(now: Date = new Date()): TransactionDatePreset[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayValue = toDateInputValue(today);
  const last7From = toDateInputValue(addLocalDays(today, -6));
  const last30From = toDateInputValue(addLocalDays(today, -29));
  const monthStart = toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  const yearStart = toDateInputValue(new Date(today.getFullYear(), 0, 1));

  return [
    { key: "today", label: "Today", from: todayValue, to: todayValue },
    { key: "last7", label: "Last 7 days", from: last7From, to: todayValue },
    { key: "last30", label: "Last 30 days", from: last30From, to: todayValue },
    { key: "thisMonth", label: "This month", from: monthStart, to: todayValue },
    {
      key: "lastMonth",
      label: "Last month",
      from: toDateInputValue(lastMonthStart),
      to: toDateInputValue(lastMonthEnd),
    },
    { key: "thisYear", label: "This year", from: yearStart, to: todayValue },
    { key: "allTime", label: "All time", from: "", to: "" },
  ];
}

export function findMatchingTransactionDatePreset(
  from: string,
  to: string,
  presets: ReadonlyArray<TransactionDatePreset>,
): TransactionDatePreset | undefined {
  return presets.find((preset) => preset.from === from && preset.to === to);
}

/** Validation message for the custom From/To inputs, or null when valid/empty. */
export function getTransactionDateRangeError(from: string, to: string): string | null {
  if (!from && !to) return null;
  if (!from || !to) return "Choose both a start and end date";
  if (from > to) return "Start date must be before end date";
  return null;
}

/** True when both custom bounds are present and in ascending order. */
export function isTransactionDateRangeValid(from: string, to: string): boolean {
  return Boolean(from && to && from <= to);
}

/** Short trigger label: preset name, or a compact custom range ("Dec 1 – Dec 18"). */
export function formatTransactionDateRangeShortLabel(
  from: string,
  to: string,
  presets: ReadonlyArray<TransactionDatePreset>,
): string {
  if (!from || !to) return "Dates";
  const preset = findMatchingTransactionDatePreset(from, to, presets);
  if (preset) return preset.label;
  if (from === to) return formatTransactionDate(from);
  const fromYear = from.slice(0, 4);
  const toYear = to.slice(0, 4);
  if (fromYear === toYear) {
    return `${formatTransactionDateShort(from)} – ${formatTransactionDateShort(to)}`;
  }
  return `${formatTransactionDate(from)} – ${formatTransactionDate(to)}`;
}

/** Chip / accessible label: "Dec 1 – Dec 18, 2026". */
export function formatTransactionDateRangeLabel(from: string, to: string): string {
  if (!from || !to) return "";
  if (from === to) return formatTransactionDate(from);
  const fromYear = from.slice(0, 4);
  const toYear = to.slice(0, 4);
  if (fromYear === toYear) {
    return `${formatTransactionDateShort(from)} – ${formatTransactionDateShort(to)}, ${toYear}`;
  }
  return `${formatTransactionDate(from)} – ${formatTransactionDate(to)}`;
}

/**
 * Keeps a selected category only when it belongs to the newly selected type.
 * With no type selected ("All"), any category stays valid.
 */
export function resolveCategoryForType(
  categoryId: string,
  type: "" | TransactionType,
  categories: ReadonlyArray<Pick<TransactionCategory, "id" | "type">>,
): string {
  if (!categoryId || !type) return categoryId;
  const selected = categories.find((category) => category.id === categoryId);
  return selected && selected.type === type ? categoryId : "";
}

/**
 * Toggles the date column sort between newest first and oldest first. Any
 * other sort (for example "Recently added") starts with newest first.
 */
export function toggleTransactionDateSort(
  sort: TransactionSortOption,
): TransactionSortOption {
  return sort === "oldest" ? "newest" : sort === "newest" ? "oldest" : "newest";
}

/**
 * In-memory handoff for the bulk-entry page: after a successful bulk save the
 * app navigates to `/transactions`, whose view consumes this flag on mount and
 * moves focus to its page heading. Never persisted (no storage) and cleared as
 * soon as it is read.
 */
let transactionsHeadingFocusRequested = false;

export function requestTransactionsHeadingFocus(): void {
  transactionsHeadingFocusRequested = true;
}

export function consumeTransactionsHeadingFocusRequest(): boolean {
  const requested = transactionsHeadingFocusRequested;
  transactionsHeadingFocusRequested = false;
  return requested;
}
