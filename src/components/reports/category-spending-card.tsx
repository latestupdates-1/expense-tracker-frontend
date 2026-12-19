"use client";

import { ChevronDown, ChevronRight, CircleHelp, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from "react";

import { CategoryIcon } from "@/components/dashboard/category-icon";
import { SectionError } from "@/components/dashboard/section-error";
import { useCurrency } from "@/components/layout/currency-provider";
import { Button } from "@/components/ui/button";
import { cardClassName } from "@/components/ui/card";
import { FilterChips, type FilterChipItem } from "@/components/ui/filter-chips";
import type { CategoryExpense, CategorySpendingReport } from "@/lib/api/types";
import { formatMonthYear } from "@/lib/date";
import {
  buildCategoryDonutSlices,
  buildCategoryTransactionsHref,
  formatCategoryPeriodSubtitle,
  formatSelectedMonthChip,
  getCategoryChartColor,
  getCategorySegmentIndex,
  getCategoryShareFromMinor,
  isDefaultCategoryPeriod,
  type CategoryDonutSlice,
  type CategoryPeriod,
  type ReportDateRange,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

import { CategoryDonut } from "./category-donut";
import { CategoryPeriodFilter } from "./category-period-filter";
import { CategorySpendingRowsSkeleton } from "./reports-skeletons";

const INITIAL_VISIBLE_CATEGORIES = 8;

interface CategorySpendingRowProps {
  category: CategoryExpense;
  totalMinor: bigint;
  /** Transactions link for categorized rows; `null` for Uncategorized. */
  href: string | null;
  /** Donut segment this row maps to (its slice, or the "Remaining" slice). */
  segmentIndex: number;
  /** Shared donut/list palette color for the dot and the bar fill. */
  color: string;
  /** True while this row's segment (slice or matching row) is highlighted. */
  highlighted: boolean;
  onHoverStart: (segmentIndex: number) => void;
  onHoverEnd: (segmentIndex: number) => void;
}

function CategorySpendingRow({
  category,
  totalMinor,
  href,
  segmentIndex,
  color,
  highlighted,
  onHoverStart,
  onHoverEnd,
}: CategorySpendingRowProps) {
  const currency = useCurrency();
  const amountMinor = currency.parseDecimalToMinorUnits(category.totalAmount) ?? 0n;
  const formattedAmount = currency.formatMinorUnits(amountMinor);
  const share = getCategoryShareFromMinor(amountMinor, totalMinor);
  const isUncategorized = href === null;

  const rowContent = (
    <>
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle-strong text-ink-secondary"
      >
        {isUncategorized ? (
          <CircleHelp className="size-[18px]" />
        ) : (
          <CategoryIcon categoryName={category.categoryName} className="size-[18px]" />
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-hidden="true"
              data-category-dot={segmentIndex}
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
            <p
              title={category.categoryName}
              className="min-w-0 flex-1 truncate text-sm font-medium leading-5 text-ink"
            >
              {category.categoryName}
            </p>
          </div>
          <p
            title={formattedAmount}
            className="min-w-0 max-w-[70%] shrink-0 truncate text-right text-sm font-semibold leading-5 tabular-nums text-ink"
          >
            {formattedAmount}
          </p>
        </div>

        {isUncategorized ? (
          <p className="mt-1 text-xs leading-4 text-ink-secondary">
            Assign a category to see where this money goes.
          </p>
        ) : (
          <div className="mt-2 flex items-center gap-3">
            <div
              aria-hidden="true"
              className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-subtle-strong"
            >
              <div
                data-category-bar={segmentIndex}
                className="h-full rounded-full"
                style={{
                  width: `${share.widthPercent}%`,
                  backgroundColor: color,
                }}
              />
            </div>
            <p className="w-10 shrink-0 text-right text-xs leading-4 tabular-nums text-ink-secondary">
              {share.label}
            </p>
          </div>
        )}
      </div>

      {!isUncategorized ? (
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "hidden size-4 shrink-0 text-ink-muted transition-opacity duration-150 motion-reduce:transition-none md:block",
            highlighted
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
        />
      ) : null}
    </>
  );

  const rowClassName = cn(
    "-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors duration-150 motion-reduce:transition-none",
    highlighted ? "bg-subtle" : "hover:bg-subtle focus-visible:bg-subtle",
  );

  return (
    <li>
      {href ? (
        <Link
          href={href}
          aria-label={`View ${category.categoryName} transactions`}
          data-category-row=""
          data-category-segment={segmentIndex}
          onMouseEnter={() => onHoverStart(segmentIndex)}
          onMouseLeave={() => onHoverEnd(segmentIndex)}
          onFocus={() => onHoverStart(segmentIndex)}
          onBlur={() => onHoverEnd(segmentIndex)}
          className={cn("focus-ring group", rowClassName)}
        >
          {rowContent}
        </Link>
      ) : (
        <div
          data-category-row=""
          data-category-segment={segmentIndex}
          onMouseEnter={() => onHoverStart(segmentIndex)}
          onMouseLeave={() => onHoverEnd(segmentIndex)}
          className={cn("group", rowClassName)}
        >
          {rowContent}
        </div>
      )}
    </li>
  );
}

interface CategorySpendingCardProps {
  /** Selected year, used by the default "Selected year" category period. */
  year: number;
  period: CategoryPeriod;
  /** Inclusive local dates fetched for the active period. */
  range: ReportDateRange;
  now: Date;
  report: CategorySpendingReport | null;
  loading: boolean;
  error: string | null;
  onPeriodChange: (period: CategoryPeriod) => void;
  onRetry: () => void;
}

/**
 * Expense spending by category for the active period. The period follows the
 * yearly-overview year in its default mode, or a month / preset / custom range
 * chosen from the shared date filter (desktop popover, mobile bottom sheet) or
 * selected on the yearly chart.
 *
 * From `md` up the body pairs a 220px donut (top five categories plus a
 * neutral "Remaining categories" slice) with the ranked list; below `md` the
 * donut stacks above the list. Donut slices, row dots and row bars share one
 * palette, and hovering or focusing a row highlights its slice (and vice
 * versa). Amounts stay decimal strings and all money and share arithmetic runs
 * on BigInt minor units.
 */
export function CategorySpendingCard({
  year,
  period,
  range,
  now,
  report,
  loading,
  error,
  onPeriodChange,
  onRetry,
}: CategorySpendingCardProps) {
  const headingId = useId();
  const listId = useId();
  const currency = useCurrency();
  const router = useRouter();

  // Keyed by period + range so changing the period collapses "Show more"
  // without an extra effect.
  const periodKey = `${period.mode}|${range.startDate}|${range.endDate}`;
  const [expandedPeriodKey, setExpandedPeriodKey] = useState<string | null>(null);
  const expanded = expandedPeriodKey === periodKey;

  // Highlighted donut/list segment, keyed by period so stale highlights from a
  // previous range never leak into the new report.
  const [activeSegmentState, setActiveSegmentState] = useState<{
    key: string;
    segment: number;
  } | null>(null);
  const activeSegment =
    activeSegmentState?.key === periodKey ? activeSegmentState.segment : null;

  const periodSubtitle = formatCategoryPeriodSubtitle(period, year, now);
  const isDefaultPeriod = isDefaultCategoryPeriod(period);
  const showSkeleton = !error && (loading || report === null);

  const focusHeading = useCallback(() => {
    window.requestAnimationFrame(() => {
      document.getElementById(headingId)?.focus({ preventScroll: true });
    });
  }, [headingId]);

  const resetToYear = useCallback(() => {
    onPeriodChange({ mode: "year" });
    focusHeading();
  }, [focusHeading, onPeriodChange]);

  const handleSegmentEnter = useCallback(
    (segment: number) => {
      setActiveSegmentState({ key: periodKey, segment });
    },
    [periodKey],
  );

  const handleSegmentLeave = useCallback(
    (segment: number) => {
      setActiveSegmentState((current) =>
        current && current.key === periodKey && current.segment === segment
          ? null
          : current,
      );
    },
    [periodKey],
  );

  const clearActiveSegment = useCallback(() => {
    setActiveSegmentState((current) =>
      current && current.key === periodKey ? null : current,
    );
  }, [periodKey]);

  // Dismiss a tap-opened highlight/tooltip when tapping elsewhere or pressing
  // Escape (keyboard focus changes are handled by the rows' blur handlers).
  useEffect(() => {
    if (activeSegment === null) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Element &&
        !target.closest("[data-category-donut], [data-category-row]")
      ) {
        clearActiveSegment();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") clearActiveSegment();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeSegment, clearActiveSegment]);

  const monthChip: FilterChipItem | null =
    period.mode === "month"
      ? {
          key: "selected-month",
          label: formatSelectedMonthChip({
            year: period.year,
            month: period.month,
          }),
          removeLabel: `Remove month filter: ${formatMonthYear(
            period.month,
            period.year,
          )}`,
          onRemove: resetToYear,
        }
      : null;

  const categories = report?.categories ?? [];
  const totalMinor = report
    ? (currency.parseDecimalToMinorUnits(report.totalExpenses) ?? 0n)
    : 0n;
  const totalLabel = currency.formatMinorUnits(totalMinor);
  const donutSlices = report
    ? buildCategoryDonutSlices(
        report.categories.map((category) => ({
          categoryId: category.categoryId,
          categoryName: category.categoryName,
          amountMinor:
            currency.parseDecimalToMinorUnits(category.totalAmount) ?? 0n,
        })),
        totalMinor,
      )
    : [];
  // Fewer than two categories (or a zero total) hides the donut; the list
  // stands alone.
  const showDonut = donutSlices.length >= 2 && totalMinor > 0n;

  const handleSliceClick = useCallback(
    (slice: CategoryDonutSlice) => {
      if (slice.isRemaining) {
        // No single category to link to: the remaining slice expands or
        // collapses the lower-ranked rows (same as "Show N more categories").
        setExpandedPeriodKey(expanded ? null : periodKey);
        return;
      }
      if (slice.categoryId) {
        router.push(buildCategoryTransactionsHref(slice.categoryId, range));
      }
      // Uncategorized has no Transactions filter, matching its non-link row.
    },
    [expanded, periodKey, range, router],
  );

  let cardBody: ReactNode;

  if (error) {
    cardBody = (
      <div className="border-t border-line px-4 py-5 md:px-6">
        <SectionError
          title="Couldn't load spending by category"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  } else if (showSkeleton || !report) {
    cardBody = (
      <>
        <span role="status" className="sr-only">
          Loading spending by category…
        </span>
        <CategorySpendingRowsSkeleton />
      </>
    );
  } else if (categories.length === 0) {
    cardBody = (
      <div className="flex flex-col items-center justify-center border-t border-line px-6 py-12 text-center sm:py-14">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-full bg-subtle-strong text-ink-secondary"
        >
          <ReceiptText className="size-5" />
        </span>
        <h3 className="mt-4 text-base font-semibold text-ink">
          No expenses in this period.
        </h3>
        {!isDefaultPeriod ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={resetToYear}
            className="mt-5"
          >
            Show full year
          </Button>
        ) : null}
      </div>
    );
  } else {
    const hiddenCount = categories.length - INITIAL_VISIBLE_CATEGORIES;
    const visibleCategories = expanded
      ? categories
      : categories.slice(0, INITIAL_VISIBLE_CATEGORIES);

    cardBody = (
      <div className="border-t border-line px-4 py-4 md:px-6 md:py-5">
        {/* The donut is decorative, so keep the period total available to
            assistive technology alongside the accessible list. */}
        <p className="sr-only">
          Total expenses: {totalLabel}
        </p>
        <div
          className={cn(
            "grid grid-cols-1 gap-6",
            showDonut &&
              "md:grid-cols-[220px_minmax(0,1fr)] md:items-center md:gap-8",
          )}
        >
          {showDonut ? (
            <CategoryDonut
              slices={donutSlices}
              totalLabel={totalLabel}
              activeIndex={activeSegment}
              onSegmentEnter={handleSegmentEnter}
              onSegmentLeave={handleSegmentLeave}
              onSliceClick={handleSliceClick}
            />
          ) : null}

          <div className="min-w-0">
            <ul
              id={listId}
              aria-label="Spending by category"
              className="divide-y divide-line"
            >
              {visibleCategories.map((category, index) => {
                const segmentIndex = getCategorySegmentIndex(index);
                return (
                  <CategorySpendingRow
                    key={category.categoryId ?? "uncategorized"}
                    category={category}
                    totalMinor={totalMinor}
                    href={
                      category.categoryId
                        ? buildCategoryTransactionsHref(category.categoryId, range)
                        : null
                    }
                    segmentIndex={segmentIndex}
                    color={getCategoryChartColor(index)}
                    highlighted={
                      activeSegment !== null && activeSegment === segmentIndex
                    }
                    onHoverStart={handleSegmentEnter}
                    onHoverEnd={handleSegmentLeave}
                  />
                );
              })}
            </ul>

            {hiddenCount > 0 ? (
              <div className="border-t border-line">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={listId}
                  onClick={() =>
                    setExpandedPeriodKey(expanded ? null : periodKey)
                  }
                  className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-sm text-sm font-medium text-brand-strong underline-offset-2 transition-colors duration-150 hover:text-brand-strong-hover hover:underline"
                >
                  {expanded
                    ? "Show less"
                    : `Show ${hiddenCount} more ${
                        hiddenCount === 1 ? "category" : "categories"
                      }`}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 transition-transform duration-150 motion-reduce:transition-none",
                      expanded && "rotate-180",
                    )}
                  />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={showSkeleton || undefined}
      className={cardClassName}
    >
      <div className="px-4 pb-4 pt-4 md:px-6 md:pb-4 md:pt-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-4">
          <div className="min-w-0">
            <h2
              tabIndex={-1}
              id={headingId}
              className="focus-ring rounded-sm text-base font-semibold text-ink sm:text-[17px]"
            >
              Spending by Category
            </h2>
            <p className="mt-0.5 text-[13px] tabular-nums text-ink-secondary">
              {periodSubtitle}
            </p>
          </div>

          <CategoryPeriodFilter
            year={year}
            period={period}
            now={now}
            onChange={onPeriodChange}
          />
        </div>

        {monthChip ? (
          <FilterChips
            chips={[monthChip]}
            showClearAll={false}
            className="mt-3"
          />
        ) : null}
      </div>

      {cardBody}
    </section>
  );
}
