"use client";

import type { ReactNode } from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import type { Transaction } from "@/lib/api/types";
import { formatTransactionDate } from "@/lib/date";
import { cn } from "@/lib/utils";

import { CategoryIcon } from "./category-icon";

interface TransactionRowProps {
  transaction: Transaction;
  /** Optional row-level actions (for example edit/delete buttons). */
  actions?: ReactNode;
}

/**
 * One transaction row.
 * Compact two-line layout at every breakpoint: description + signed amount on
 * the first line, category · date + type label on the second. The category
 * icon joins from `md` up. Long descriptions truncate with the full text in
 * `title`, and the amount never shrinks or wraps.
 */
export function TransactionRow({ transaction, actions }: TransactionRowProps) {
  const currency = useCurrency();
  const isIncome = transaction.type === "INCOME";
  const categoryLabel = transaction.category?.name ?? "Uncategorized";
  const amountLabel = currency.formatSignedAmount(
    transaction.amount,
    transaction.type,
  );
  const typeLabel = isIncome ? "Income" : "Expense";

  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-subtle sm:gap-4">
      <span
        aria-hidden="true"
        className={cn(
          "hidden size-10 shrink-0 items-center justify-center rounded-full md:flex",
          isIncome ? "bg-income-soft text-income-strong" : "bg-subtle-strong text-ink-secondary",
        )}
      >
        <CategoryIcon categoryName={transaction.category?.name} className="size-[18px]" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p title={transaction.description} className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
            {transaction.description}
          </p>
          <p
            title={amountLabel}
            className={cn(
              "shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums",
              isIncome ? "text-income-strong" : "text-expense-strong",
            )}
          >
            {amountLabel}
          </p>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center justify-between gap-3 text-xs text-ink-secondary">
          <p className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="truncate" title={categoryLabel}>
              {categoryLabel}
            </span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              {formatTransactionDate(transaction.transactionDate)}
            </span>
          </p>
          <span className="shrink-0">{typeLabel}</span>
        </div>
      </div>

      {actions ? (
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">{actions}</div>
      ) : null}
    </li>
  );
}
