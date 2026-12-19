import type {
  Category,
  CreateCategoryInput,
  TransactionType,
  UpdateCategoryInput,
} from "@/lib/api/types";
import { toDateInputValue } from "@/lib/date";

/**
 * Categories page helpers: form validation, update payload diffing, spending
 * period ranges and the URL-synced filter model. Limits mirror the backend DTOs.
 */

export const CATEGORY_NAME_MIN_LENGTH = 2;
export const CATEGORY_NAME_MAX_LENGTH = 100;
export const CATEGORY_DESCRIPTION_MAX_LENGTH = 500;
/** Matches the backend name limit; search is applied locally to loaded categories. */
export const CATEGORY_SEARCH_MAX_LENGTH = CATEGORY_NAME_MAX_LENGTH;

export const CATEGORY_TYPE_OPTIONS: ReadonlyArray<{
  value: TransactionType;
  label: string;
}> = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
];

export function categoryTypeLabel(type: TransactionType): string {
  return type === "INCOME" ? "Income" : "Expense";
}

/* -------------------------------------------------------------------------- */
/* Spending period                                                            */
/* -------------------------------------------------------------------------- */

export type CategorySpendingPeriod = "month" | "year" | "all";

export const CATEGORY_SPENDING_PERIOD_OPTIONS: ReadonlyArray<{
  value: CategorySpendingPeriod;
  label: string;
}> = [
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All time" },
];

export const DEFAULT_CATEGORY_SPENDING_PERIOD: CategorySpendingPeriod = "year";

export interface CategorySpendingRange {
  /** Inclusive local calendar date (`YYYY-MM-DD`), empty for all time. */
  startDate: string;
  /** Inclusive local calendar date (`YYYY-MM-DD`), empty for all time. */
  endDate: string;
}

/**
 * Local-calendar date bounds for the spending period:
 *   - This month: first day of the current month through today
 *   - This year:  January 1 through today
 *   - All time:   no bounds
 */
export function getCategorySpendingRange(
  period: CategorySpendingPeriod,
  now: Date | string = new Date(),
): CategorySpendingRange {
  if (period === "all") return { startDate: "", endDate: "" };
  // A string is already a local `YYYY-MM-DD` calendar date, so slicing it
  // never shifts by timezone; a Date is converted from its local parts.
  const endDate = typeof now === "string" ? now : toDateInputValue(now);
  if (period === "month") {
    return { startDate: `${endDate.slice(0, 7)}-01`, endDate };
  }
  return { startDate: `${endDate.slice(0, 4)}-01-01`, endDate };
}

/**
 * Builds the Transactions page link for a category, matching the selected
 * spending period with the same `category`, `from` and `to` URL parameters
 * the Transactions page reads.
 */
export function buildCategoryTransactionsHref(
  categoryId: string,
  period: CategorySpendingPeriod,
  now: Date | string = new Date(),
): string {
  const params = new URLSearchParams();
  params.set("category", categoryId);
  const { startDate, endDate } = getCategorySpendingRange(period, now);
  if (startDate && endDate) {
    params.set("from", startDate);
    params.set("to", endDate);
  }
  return `/transactions?${params.toString()}`;
}

/**
 * Formats the backend's two-decimal share string (`"60.00"` means 60%) with
 * trailing zeros trimmed. Values above zero but under 1% display as `<1%`.
 * Decimal strings are handled textually (no floating-point math).
 */
export function formatCategorySpendingShare(percentage: string): string {
  const trimmed = percentage.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return "0%";
  const whole = match[1].replace(/^0+(?=\d)/, "");
  const fraction = match[2] ?? "";
  if (whole === "0") {
    return /[1-9]/.test(fraction) ? "<1%" : "0%";
  }
  const normalizedFraction = fraction.replace(/0+$/, "");
  return normalizedFraction ? `${whole}.${normalizedFraction}%` : `${whole}%`;
}

/* -------------------------------------------------------------------------- */
/* URL-synced filters                                                         */
/* -------------------------------------------------------------------------- */

export interface CategoryFilters {
  type: "" | TransactionType;
  search: string;
  period: CategorySpendingPeriod;
}

export const DEFAULT_CATEGORY_FILTERS: CategoryFilters = {
  type: "",
  search: "",
  period: DEFAULT_CATEGORY_SPENDING_PERIOD,
};

function parsePeriodParam(value: string | null): CategorySpendingPeriod {
  const normalized = value?.trim().toLowerCase();
  const match = CATEGORY_SPENDING_PERIOD_OPTIONS.find(
    (option) => option.value === normalized,
  );
  return match ? match.value : DEFAULT_CATEGORY_SPENDING_PERIOD;
}

/** Reads and validates category filters from a location search string; invalid values are ignored. */
export function parseCategoryFilters(search: string): CategoryFilters {
  const params = new URLSearchParams(search);

  const rawType = params.get("type")?.trim().toUpperCase();
  const type: "" | TransactionType =
    rawType === "INCOME" || rawType === "EXPENSE" ? rawType : "";

  const rawSearch = params.get("search")?.trim() ?? "";
  const searchValue = rawSearch.slice(0, CATEGORY_SEARCH_MAX_LENGTH);

  return {
    type,
    search: searchValue,
    period: parsePeriodParam(params.get("period")),
  };
}

export function areCategoryFiltersEqual(
  a: CategoryFilters,
  b: CategoryFilters,
): boolean {
  return (
    a.type === b.type && a.search === b.search && a.period === b.period
  );
}

/** Serializes applied filters; the default spending period is omitted. */
export function buildCategorySearchParams(filters: CategoryFilters): string {
  const params = new URLSearchParams();
  if (filters.type) params.set("type", filters.type);
  if (filters.search) params.set("search", filters.search);
  if (filters.period !== DEFAULT_CATEGORY_SPENDING_PERIOD) {
    params.set("period", filters.period);
  }
  return params.toString();
}

/** True when search or type narrows the visible category list (period does not). */
export function hasActiveCategoryFilters(filters: CategoryFilters): boolean {
  return filters.type !== "" || filters.search !== "";
}

/** Local filtering over the loaded list (the list endpoint has no search/pagination). */
export function categoryMatchesFilters(
  category: Category,
  filters: CategoryFilters,
): boolean {
  if (filters.type && category.type !== filters.type) return false;
  if (!filters.search) return true;
  const query = filters.search.toLowerCase();
  return (
    category.name.toLowerCase().includes(query) ||
    (category.description?.toLowerCase().includes(query) ?? false)
  );
}

export interface CategoryFormValues {
  name: string;
  description: string;
  type: TransactionType;
}

export type CategoryFormField = "name" | "description" | "type";
export type CategoryFormErrors = Partial<Record<CategoryFormField, string>>;

export const DUPLICATE_CATEGORY_NAME_MESSAGE =
  "A category with this name already exists.";

/**
 * True when another category of the same type already uses this name
 * (case-insensitive). The category being edited is excluded via `excludeId`.
 */
export function hasDuplicateCategoryName(
  categories: ReadonlyArray<Pick<Category, "id" | "name" | "type">>,
  name: string,
  type: TransactionType,
  excludeId?: string,
): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  return categories.some(
    (category) =>
      category.id !== excludeId &&
      category.type === type &&
      category.name.trim().toLowerCase() === normalized,
  );
}

/** Client-side validation mirroring the backend create/update DTO rules. */
export function validateCategoryForm(
  values: CategoryFormValues,
): CategoryFormErrors {
  const errors: CategoryFormErrors = {};

  const name = values.name.trim();
  if (!name) {
    errors.name = "Enter a category name.";
  } else if (name.length < CATEGORY_NAME_MIN_LENGTH) {
    errors.name = `Name must be at least ${CATEGORY_NAME_MIN_LENGTH} characters long.`;
  } else if (name.length > CATEGORY_NAME_MAX_LENGTH) {
    errors.name = `Name must not exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`;
  }

  const description = values.description.trim();
  if (description.length > CATEGORY_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must not exceed ${CATEGORY_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (values.type !== "INCOME" && values.type !== "EXPENSE") {
    errors.type = "Choose a category type.";
  }

  return errors;
}

export function buildCategoryCreateInput(
  values: CategoryFormValues,
): CreateCategoryInput {
  const name = values.name.trim();
  const description = values.description.trim();
  return description
    ? { name, description, type: values.type }
    : { name, type: values.type };
}

/** Sends only the fields that differ from the saved category. */
export function buildCategoryUpdateInput(
  original: Category,
  values: CategoryFormValues,
): UpdateCategoryInput {
  const input: UpdateCategoryInput = {};
  const name = values.name.trim();
  const description = values.description.trim();
  const nextDescription = description === "" ? null : description;

  if (name !== original.name) input.name = name;
  if (nextDescription !== (original.description ?? null)) {
    input.description = nextDescription;
  }
  if (values.type !== original.type) input.type = values.type;

  return input;
}
