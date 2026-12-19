"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

type PaginationItem =
  | { type: "page"; page: number }
  | { type: "ellipsis"; key: string };

/**
 * Builds a compact page list: every page when there are at most seven, or the
 * first/last pages plus the current page and its neighbours with ellipses.
 */
export function getPaginationItems(
  currentPage: number,
  totalPages: number,
): PaginationItem[] {
  const safeTotal = Math.max(1, Math.trunc(totalPages));
  const page = Math.min(Math.max(1, Math.trunc(currentPage)), safeTotal);

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, index) => ({
      type: "page" as const,
      page: index + 1,
    }));
  }

  const pages = new Set<number>([1, safeTotal, page - 1, page, page + 1]);
  if (page <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (page >= safeTotal - 2) {
    pages.add(safeTotal - 1);
    pages.add(safeTotal - 2);
    pages.add(safeTotal - 3);
  }

  const sorted = Array.from(pages)
    .filter((value) => value >= 1 && value <= safeTotal)
    .sort((left, right) => left - right);

  const items: PaginationItem[] = [];
  let previous = 0;
  for (const value of sorted) {
    if (previous !== 0 && value - previous > 1) {
      items.push({ type: "ellipsis", key: `ellipsis-${previous}` });
    }
    items.push({ type: "page", page: value });
    previous = value;
  }
  return items;
}

interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

const arrowButtonClassName =
  "focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-3 text-sm font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:pointer-events-none disabled:opacity-45 md:h-9";

/**
 * Numbered pagination with Previous/Next buttons.
 * Below `md` it collapses to "Page X of Y" with 44px icon buttons; from `md`
 * up it shows numbered pages with ellipses and labelled Previous/Next.
 * Renders nothing when there is only one page.
 */
export function Pagination({
  page,
  totalPages,
  onPageChange,
  disabled = false,
  ariaLabel = "Pagination",
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const items = getPaginationItems(page, totalPages);
  const onFirstPage = page <= 1;
  const onLastPage = page >= totalPages;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn("flex items-center gap-1 md:gap-1.5", className)}
    >
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || onFirstPage}
        aria-label="Previous page"
        title="Previous page"
        className={cn(arrowButtonClassName, "px-0 md:px-3")}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        <span className="hidden md:inline">Previous</span>
      </button>

      <span className="px-1.5 text-[13px] tabular-nums text-ink-secondary md:hidden">
        Page {page} of {totalPages}
      </span>

      <ol className="hidden items-center gap-1 md:flex">
        {items.map((item) =>
          item.type === "ellipsis" ? (
            <li
              key={item.key}
              aria-hidden="true"
              className="flex h-9 w-7 items-center justify-center text-sm text-ink-secondary"
            >
              …
            </li>
          ) : (
            <li key={item.page}>
              <button
                type="button"
                onClick={() => onPageChange(item.page)}
                disabled={disabled}
                aria-label={`Page ${item.page}`}
                aria-current={item.page === page ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex h-9 min-w-9 items-center justify-center rounded-control border px-2 text-sm font-medium tabular-nums transition-colors duration-150 disabled:pointer-events-none",
                  item.page === page
                    ? "border-brand/40 bg-brand-soft text-brand-strong"
                    : "border-transparent text-ink-secondary hover:bg-subtle-strong hover:text-ink",
                )}
              >
                {item.page}
              </button>
            </li>
          ),
        )}
      </ol>

      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || onLastPage}
        aria-label="Next page"
        title="Next page"
        className={cn(arrowButtonClassName, "px-0 md:px-3")}
      >
        <span className="hidden md:inline">Next</span>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
