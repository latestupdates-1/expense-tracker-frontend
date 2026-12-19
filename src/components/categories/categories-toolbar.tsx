"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Search,
  X,
} from "lucide-react";
import { useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import type { TransactionType } from "@/lib/api/types";
import {
  CATEGORY_SEARCH_MAX_LENGTH,
  CATEGORY_SPENDING_PERIOD_OPTIONS,
  type CategoryFilters,
  type CategorySpendingPeriod,
} from "@/lib/categories";
import { cn } from "@/lib/utils";

export interface CategoryCounts {
  all: number;
  expense: number;
  income: number;
}

interface CategoriesToolbarProps {
  filters: CategoryFilters;
  searchInput: string;
  counts: CategoryCounts | null;
  /** Quiet count line in the toolbar area ("14 categories"). */
  countLabel: string;
  updating: boolean;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onTypeChange: (type: "" | TransactionType) => void;
  onPeriodChange: (period: CategorySpendingPeriod) => void;
}

const selectClassName =
  "focus-ring h-10 w-full min-w-0 appearance-none truncate rounded-input border border-line bg-surface pl-3 pr-8 text-sm text-ink transition-colors duration-150 hover:border-line-strong focus:border-brand";

/**
 * Categories card toolbar: a quiet count line above one row of 40px controls —
 * search, the All / Expense / Income segmented control with live counts, and
 * the spending period selector (hidden while filtering to Income).
 */
export function CategoriesToolbar({
  filters,
  searchInput,
  counts,
  countLabel,
  updating,
  onSearchChange,
  onClearSearch,
  onTypeChange,
  onPeriodChange,
}: CategoriesToolbarProps) {
  const formId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const ids = {
    search: `${formId}-search`,
    period: `${formId}-period`,
  };

  const typeOptions: ReadonlyArray<
    SegmentedControlOption<"" | TransactionType>
  > = [
    {
      value: "",
      label: counts ? `All ${counts.all}` : "All",
    },
    {
      value: "EXPENSE",
      label: counts ? `Expense ${counts.expense}` : "Expense",
      icon: ArrowUpRight,
      tone: "expense",
      iconClassName: "hidden lg:block",
    },
    {
      value: "INCOME",
      label: counts ? `Income ${counts.income}` : "Income",
      icon: ArrowDownLeft,
      tone: "income",
      iconClassName: "hidden lg:block",
    },
  ];

  const showPeriod = filters.type !== "INCOME";

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && searchInput !== "") {
      event.preventDefault();
      onClearSearch();
    }
  }

  return (
    <div
      role="search"
      aria-label="Filter categories"
      className="px-4 pb-4 pt-4 sm:px-6"
    >
      <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
        <p className="text-[13px] tabular-nums text-ink-secondary">
          {countLabel}
        </p>
        {updating ? (
          <span
            role="status"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink-secondary"
          >
            <Spinner className="size-3.5" />
            Updating…
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-3">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
          />
          <input
            ref={searchInputRef}
            id={ids.search}
            data-category-search=""
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={CATEGORY_SEARCH_MAX_LENGTH}
            placeholder="Search categories…"
            aria-label="Search categories"
            value={searchInput}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            className={cn(
              "focus-ring h-10 w-full min-w-0 rounded-input border border-line bg-surface pl-9 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-line-strong focus:border-brand",
              searchInput ? "pr-10" : "pr-3",
            )}
          />
          {searchInput ? (
            <button
              type="button"
              onClick={() => {
                onClearSearch();
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              title="Clear search"
              className="focus-ring absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-input text-ink-secondary transition-colors duration-150 hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <SegmentedControl
          value={filters.type}
          options={typeOptions}
          onChange={onTypeChange}
          ariaLabel="Filter by type"
          className="w-full md:w-auto md:shrink-0"
        />

        {showPeriod ? (
          <div className="flex w-full min-w-0 items-center gap-2 md:w-auto md:shrink-0">
            <label
              htmlFor={ids.period}
              className="shrink-0 text-[13px] font-medium text-ink-secondary"
            >
              Spent:
            </label>
            <div className="relative min-w-0 flex-1 md:flex-none">
              <select
                id={ids.period}
                value={filters.period}
                onChange={(event) =>
                  onPeriodChange(event.target.value as CategorySpendingPeriod)
                }
                className={cn(selectClassName, "md:w-[7.75rem]")}
              >
                {CATEGORY_SPENDING_PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
