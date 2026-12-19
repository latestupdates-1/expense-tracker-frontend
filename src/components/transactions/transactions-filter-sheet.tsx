"use client";

import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  ChevronDown,
  Tag,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { DateRangePanel } from "@/components/ui/date-range-filter";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { TransactionCategory, TransactionType } from "@/lib/api/types";
import {
  TRANSACTION_SORT_OPTIONS,
  isTransactionDateRangeValid,
  resolveCategoryForType,
  type TransactionDatePreset,
  type TransactionFilters,
  type TransactionSortOption,
} from "@/lib/transactions";
import { cn } from "@/lib/utils";

const TYPE_OPTIONS = [
  { value: "" as const, label: "All" },
  { value: "INCOME" as const, label: "Income", icon: ArrowDownLeft, tone: "income" as const },
  { value: "EXPENSE" as const, label: "Expense", icon: ArrowUpRight, tone: "expense" as const },
];

const selectClassName =
  "focus-ring h-11 w-full min-w-0 appearance-none truncate rounded-input border border-line bg-surface pl-9 pr-9 text-sm text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70";

export interface TransactionFilterSheetValues {
  type: "" | TransactionType;
  categoryId: string;
  sort: TransactionSortOption;
  startDate: string;
  endDate: string;
}

interface TransactionsFilterSheetProps {
  filters: TransactionFilters;
  categories: TransactionCategory[];
  categoriesLoading: boolean;
  categoriesError: string | null;
  onRetryCategories: () => void;
  datePresets: ReadonlyArray<TransactionDatePreset>;
  onApply: (values: TransactionFilterSheetValues) => void;
  onClose: () => void;
}

/**
 * Mobile filter bottom sheet (below `md`). Edits a draft copy of the type,
 * category, sort and date-range filters; Reset restores defaults in the sheet
 * and Show results applies them to the list.
 */
export function TransactionsFilterSheet({
  filters,
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
  datePresets,
  onApply,
  onClose,
}: TransactionsFilterSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idPrefix = useId();
  const titleId = `${idPrefix}-title`;
  const categoryId = `${idPrefix}-category`;
  const sortId = `${idPrefix}-sort`;
  const categoryErrorId = `${idPrefix}-category-error`;

  const [draftType, setDraftType] = useState<"" | TransactionType>(filters.type);
  const [draftCategoryId, setDraftCategoryId] = useState(filters.categoryId);
  const [draftSort, setDraftSort] = useState<TransactionSortOption>(filters.sort);
  const [draftFrom, setDraftFrom] = useState(filters.startDate);
  const [draftTo, setDraftTo] = useState(filters.endDate);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  const dateReady =
    (draftFrom === "" && draftTo === "") ||
    isTransactionDateRangeValid(draftFrom, draftTo);

  const expenseCategories =
    draftType === "" || draftType === "EXPENSE"
      ? categories.filter((category) => category.type === "EXPENSE")
      : [];
  const incomeCategories =
    draftType === "" || draftType === "INCOME"
      ? categories.filter((category) => category.type === "INCOME")
      : [];
  const selectedCategory = categories.find(
    (category) => category.id === draftCategoryId,
  );
  const selectedCategoryMissing = draftCategoryId !== "" && !selectedCategory;

  function handleTypeChange(nextType: "" | TransactionType) {
    setDraftType(nextType);
    setDraftCategoryId((current) =>
      resolveCategoryForType(current, nextType, categories),
    );
  }

  function handleReset() {
    setDraftType("");
    setDraftCategoryId("");
    setDraftSort("newest");
    setDraftFrom("");
    setDraftTo("");
  }

  function handleShowResults() {
    if (!dateReady) return;
    onApply({
      type: draftType,
      categoryId: draftCategoryId,
      sort: draftSort,
      startDate: draftFrom,
      endDate: draftTo,
    });
  }

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className={cn(
        "fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[88dvh] flex-col overflow-hidden rounded-t-card rounded-b-none border-x border-t border-line bg-surface p-0 text-ink shadow-dialog",
        "open:flex animate-sheet-in backdrop:animate-fade-in backdrop:bg-overlay",
        "motion-reduce:animate-none",
      )}
    >
      <div
        aria-hidden="true"
        className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong"
      />

      <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-2">
        <h2 id={titleId} className="text-base font-semibold text-ink">
          Filters
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close filters"
          className="focus-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
        >
          <X className="size-[18px]" aria-hidden="true" />
        </button>
      </header>

      <div className="flex min-h-0 flex-auto flex-col gap-5 overflow-y-auto px-5 pb-5 pt-1">
        <div>
          <p id={`${idPrefix}-type-label`} className="mb-1.5 text-sm font-medium text-ink">
            Type
          </p>
          <SegmentedControl
            value={draftType}
            options={TYPE_OPTIONS}
            onChange={handleTypeChange}
            ariaLabel="Filter by type"
            className="w-full"
          />
        </div>

        <div>
          <label htmlFor={categoryId} className="mb-1.5 block text-sm font-medium text-ink">
            Category
          </label>
          <div className="relative">
            <Tag
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2",
                draftCategoryId !== "" ? "text-brand-strong" : "text-ink-secondary",
              )}
            />
            <select
              id={categoryId}
              value={draftCategoryId}
              disabled={categoriesLoading}
              aria-describedby={categoriesError ? categoryErrorId : undefined}
              onChange={(event) => setDraftCategoryId(event.target.value)}
              className={cn(
                selectClassName,
                draftCategoryId !== ""
                  ? "border-brand/50 bg-brand-soft hover:border-brand/70"
                  : "hover:border-line-strong",
              )}
            >
              <option value="">
                {categoriesLoading ? "Loading…" : "All categories"}
              </option>
              {selectedCategoryMissing ? (
                <option value={draftCategoryId}>Selected category</option>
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
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
            />
          </div>
          {categoriesError ? (
            <p id={categoryErrorId} className="mt-1.5 text-xs text-expense-strong">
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

        <div>
          <label htmlFor={sortId} className="mb-1.5 block text-sm font-medium text-ink">
            Sort
          </label>
          <div className="relative">
            <ArrowUpDown
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
            />
            <select
              id={sortId}
              value={draftSort}
              onChange={(event) =>
                setDraftSort(event.target.value as TransactionSortOption)
              }
              className={cn(selectClassName, "hover:border-line-strong")}
            >
              {TRANSACTION_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
            />
          </div>
        </div>

        <section aria-labelledby={`${idPrefix}-dates-label`}>
          <h3
            id={`${idPrefix}-dates-label`}
            className="mb-1.5 text-sm font-medium text-ink"
          >
            Dates
          </h3>
          <DateRangePanel
            draftFrom={draftFrom}
            draftTo={draftTo}
            presets={datePresets}
            onDraftChange={(patch) => {
              if (patch.from !== undefined) setDraftFrom(patch.from);
              if (patch.to !== undefined) setDraftTo(patch.to);
            }}
            onSelectPreset={(preset) => {
              setDraftFrom(preset.from);
              setDraftTo(preset.to);
            }}
          />
        </section>
      </div>

      <div className="grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
        <Button
          variant="secondary"
          onClick={handleReset}
          className="h-11 w-full"
        >
          Reset
        </Button>
        <Button
          onClick={handleShowResults}
          disabled={!dateReady}
          className="h-11 w-full"
        >
          Show results
        </Button>
      </div>
    </dialog>
  );
}
