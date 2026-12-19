"use client";

import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  ChevronDown,
  Search,
  SlidersHorizontal,
  Tag,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useId,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { DateRangeFilter } from "@/components/ui/date-range-filter";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { TransactionCategory, TransactionType } from "@/lib/api/types";
import {
  DEFAULT_TRANSACTION_FILTERS,
  TRANSACTION_SEARCH_MAX_LENGTH,
  TRANSACTION_SORT_OPTIONS,
  type TransactionDatePreset,
  type TransactionFilters,
  type TransactionSortOption,
} from "@/lib/transactions";
import { cn } from "@/lib/utils";

const selectClassName =
  "focus-ring h-10 w-full min-w-0 appearance-none truncate rounded-input border pl-9 pr-8 text-sm transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70";
const selectIdleClassName =
  "border-line bg-surface text-ink hover:border-line-strong";
const selectActiveClassName =
  "border-brand/50 bg-brand-soft text-ink hover:border-brand/70";

const TYPE_SEGMENT_OPTIONS = [
  { value: "" as const, label: "All" },
  { value: "INCOME" as const, label: "Income", icon: ArrowDownLeft, tone: "income" as const },
  { value: "EXPENSE" as const, label: "Expense", icon: ArrowUpRight, tone: "expense" as const },
];

interface SelectFilterProps {
  id: string;
  label: string;
  title: string;
  icon: LucideIcon;
  value: string;
  active: boolean;
  disabled?: boolean;
  describedBy?: string;
  wrapperClassName?: string;
  onChange: (value: string) => void;
  children: ReactNode;
}

/** Icon-led native select used for category and sort filters. */
function SelectFilter({
  id,
  label,
  title,
  icon: Icon,
  value,
  active,
  disabled = false,
  describedBy,
  wrapperClassName,
  onChange,
  children,
}: SelectFilterProps) {
  return (
    <div className={cn("relative min-w-0", wrapperClassName)}>
      <Icon
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2",
          active ? "text-brand-strong" : "text-ink-secondary",
        )}
      />
      <select
        id={id}
        aria-label={label}
        title={title}
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          selectClassName,
          active ? selectActiveClassName : selectIdleClassName,
        )}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
      />
    </div>
  );
}

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
}

function SearchField({ value, onChange, onClear }: SearchFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && value !== "") {
      event.preventDefault();
      onClear();
    }
  }

  return (
    <div className="relative min-w-0">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
      />
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={TRANSACTION_SEARCH_MAX_LENGTH}
        placeholder="Search descriptions…"
        aria-label="Search transactions"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className={cn(
          "focus-ring h-10 w-full min-w-0 rounded-input border border-line bg-surface pl-9 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-line-strong focus:border-brand",
          value ? "pr-10" : "pr-3",
        )}
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onClear();
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          title="Clear search"
          className="focus-ring absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-input text-ink-secondary transition-colors duration-150 hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

interface TransactionsFilterBarProps {
  filters: TransactionFilters;
  searchInput: string;
  categories: TransactionCategory[];
  categoriesLoading: boolean;
  categoriesError: string | null;
  onRetryCategories: () => void;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onFilterChange: (patch: Partial<TransactionFilters>) => void;
  datePresets: ReadonlyArray<TransactionDatePreset>;
  dateRangeLabel: string;
  activeFilterCount: number;
  filterSheetOpen: boolean;
  filterButtonRef: RefObject<HTMLButtonElement | null>;
  onOpenFilterSheet: () => void;
}

/**
 * Filter toolbar at the top of the transactions card.
 *
 * Desktop/tablet: search, All/Income/Expense segmented control, category and
 * sort dropdowns, and the Dates popover in a wrapping row (on narrower widths
 * the dropdowns move to a tidy second row). Below `md` only the full-width
 * search and a Filters button remain, opening the bottom sheet.
 */
export function TransactionsFilterBar({
  filters,
  searchInput,
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
  onSearchChange,
  onClearSearch,
  onFilterChange,
  datePresets,
  dateRangeLabel,
  activeFilterCount,
  filterSheetOpen,
  filterButtonRef,
  onOpenFilterSheet,
}: TransactionsFilterBarProps) {
  const formId = useId();
  const ids = {
    category: `${formId}-category`,
    sort: `${formId}-sort`,
    categoryError: `${formId}-category-error`,
  };

  const expenseCategories =
    filters.type === "" || filters.type === "EXPENSE"
      ? categories.filter((category) => category.type === "EXPENSE")
      : [];
  const incomeCategories =
    filters.type === "" || filters.type === "INCOME"
      ? categories.filter((category) => category.type === "INCOME")
      : [];

  // Keep a URL-provided category visible while categories load or when they
  // failed to load, instead of silently showing "All categories".
  const selectedCategory = categories.find(
    (category) => category.id === filters.categoryId,
  );
  const selectedCategoryMissing = filters.categoryId !== "" && !selectedCategory;

  return (
    <div
      role="search"
      aria-label="Filter transactions"
      className="px-4 pb-3 pt-4 sm:px-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-36">
          <SearchField
            value={searchInput}
            onChange={onSearchChange}
            onClear={onClearSearch}
          />
        </div>

        <button
          ref={filterButtonRef}
          type="button"
          onClick={onOpenFilterSheet}
          aria-haspopup="dialog"
          aria-expanded={filterSheetOpen}
          className="focus-ring inline-flex h-10 shrink-0 items-center gap-1.5 rounded-input border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-line-strong md:hidden"
        >
          <SlidersHorizontal className="size-4 text-ink-secondary" aria-hidden="true" />
          Filters
          {activeFilterCount > 0 ? (
            <span
              aria-label={`${activeFilterCount} active ${activeFilterCount === 1 ? "filter" : "filters"}`}
              className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-strong px-1.5 text-xs font-semibold tabular-nums text-on-brand"
            >
              {activeFilterCount}
            </span>
          ) : null}
        </button>

        <SegmentedControl
          value={filters.type}
          options={TYPE_SEGMENT_OPTIONS}
          onChange={(value) =>
            onFilterChange({
              type: value as "" | TransactionType,
              page: 1,
            })
          }
          ariaLabel="Filter by type"
          className="hidden shrink-0 md:inline-grid"
        />

        <div className="hidden w-full min-w-0 flex-wrap items-center gap-3 md:flex xl:w-auto xl:flex-nowrap">
          <SelectFilter
            id={ids.category}
            label="Filter by category"
            title={
              selectedCategory
                ? `Category: ${selectedCategory.name}`
                : "Filter by category"
            }
            icon={Tag}
            value={filters.categoryId}
            active={filters.categoryId !== ""}
            disabled={categoriesLoading}
            describedBy={categoriesError ? ids.categoryError : undefined}
            wrapperClassName="flex-1 basis-36 xl:w-[10rem] xl:flex-none"
            onChange={(value) =>
              onFilterChange({ categoryId: value, page: 1 })
            }
          >
            <option value="">
              {categoriesLoading ? "Loading…" : "All categories"}
            </option>
            {selectedCategoryMissing ? (
              <option value={filters.categoryId}>Selected category</option>
            ) : null}
            {!categoriesLoading && expenseCategories.length > 0 ? (
              <optgroup label="Expense">
                {expenseCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {!categoriesLoading && incomeCategories.length > 0 ? (
              <optgroup label="Income">
                {incomeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </SelectFilter>

          <SelectFilter
            id={ids.sort}
            label="Sort transactions"
            title="Sort transactions"
            icon={ArrowUpDown}
            value={filters.sort}
            active={filters.sort !== DEFAULT_TRANSACTION_FILTERS.sort}
            wrapperClassName="flex-1 basis-36 xl:w-[10.5rem] xl:flex-none"
            onChange={(value) =>
              onFilterChange({
                sort: value as TransactionSortOption,
                page: 1,
              })
            }
          >
            {TRANSACTION_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectFilter>

          <DateRangeFilter
            from={filters.startDate}
            to={filters.endDate}
            activeLabel={dateRangeLabel}
            presets={datePresets}
            onApplyRange={({ from, to }) =>
              onFilterChange({ startDate: from, endDate: to, page: 1 })
            }
          />
        </div>
      </div>

      {categoriesError ? (
        <p id={ids.categoryError} className="mt-2 text-xs text-expense-strong">
          Categories couldn&apos;t load.{" "}
          <button
            type="button"
            onClick={onRetryCategories}
            className="focus-ring rounded-sm font-medium underline underline-offset-2 hover:text-expense-strong"
          >
            Retry
          </button>
        </p>
      ) : null}
    </div>
  );
}
