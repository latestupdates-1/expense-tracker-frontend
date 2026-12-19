"use client";

import { ChevronDown } from "lucide-react";
import { useId } from "react";

import { Pagination } from "@/components/ui/pagination";
import type { TransactionListResponse } from "@/lib/api/types";
import {
  TRANSACTION_PAGE_SIZE_OPTIONS,
  type TransactionPageSize,
} from "@/lib/transactions";
import { cn } from "@/lib/utils";

function formatListSummary(data: TransactionListResponse): string {
  if (data.total === 0) return "No transactions";
  const start = (data.page - 1) * data.limit + 1;
  const end = Math.min(data.page * data.limit, data.total);
  const noun = data.total === 1 ? "transaction" : "transactions";
  return `Showing ${start}–${end} of ${data.total} ${noun}`;
}

interface TransactionsPaginationProps {
  data: TransactionListResponse;
  /** True while a request is in flight; disables the page controls. */
  loading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (limit: TransactionPageSize) => void;
}

/**
 * Table footer: element count, rows-per-page selector (desktop only) and
 * numbered pagination (simplified to "Page X of Y" below `md`).
 */
export function TransactionsPagination({
  data,
  loading,
  onPageChange,
  onPageSizeChange,
}: TransactionsPaginationProps) {
  const idPrefix = useId();
  const pageSizeId = `${idPrefix}-page-size`;
  const showControls = data.total > 0;

  return (
    <div className="border-t border-line px-4 py-4 sm:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-4">
        <p className="text-[13px] tabular-nums text-ink-secondary">
          {formatListSummary(data)}
        </p>

        {showControls ? (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:ml-auto md:justify-start",
              data.totalPages <= 1 && "hidden md:flex",
            )}
          >
            <div className="hidden items-center gap-2 md:flex">
              <label
                htmlFor={pageSizeId}
                className="whitespace-nowrap text-[13px] text-ink-secondary"
              >
                Rows per page
              </label>
              <div className="relative">
                <select
                  id={pageSizeId}
                  aria-label="Rows per page"
                  data-transactions-page-size=""
                  value={data.limit}
                  onChange={(event) =>
                    onPageSizeChange(
                      Number(event.target.value) as TransactionPageSize,
                    )
                  }
                  className="focus-ring h-9 w-[4.5rem] appearance-none rounded-input border border-line bg-surface pl-2.5 pr-7 text-sm tabular-nums text-ink transition-colors duration-150 hover:border-line-strong focus:border-brand"
                >
                  {TRANSACTION_PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
                />
              </div>
            </div>

            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              onPageChange={onPageChange}
              disabled={loading}
              ariaLabel="Transactions pagination"
              className="w-full justify-between md:w-auto md:justify-start"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
