"use client";

import type { LucideIcon } from "lucide-react";

import { useCurrency } from "@/components/layout/currency-provider";
import { cardClassName } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface MonthlySummaryCardProps {
  title: string;
  /** Current-month total as a two-decimal string. */
  amount: string;
  tone: "income" | "expense";
  icon: LucideIcon;
}

/**
 * Compact current-month income or expense summary.
 * Amounts carry an explicit leading `+` / `−` so meaning never relies on colour,
 * and stay in ink navy for calm contrast. The period sub-label notes that the
 * figures follow the backend's UTC calendar month.
 */
export function MonthlySummaryCard({
  title,
  amount,
  tone,
  icon: Icon,
}: MonthlySummaryCardProps) {
  const currency = useCurrency();
  const isIncome = tone === "income";
  const formattedAmount = currency.formatSignedAmount(
    amount,
    isIncome ? "INCOME" : "EXPENSE",
  );

  return (
    <article className={cn(cardClassName, "min-w-0 p-5 sm:p-6")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-medium text-ink-secondary sm:text-sm">{title}</h2>
          <p
            className="mt-0.5 text-xs text-ink-secondary"
            title="Based on the current calendar month (UTC)."
          >
            This month
          </p>
        </div>
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full",
            isIncome
              ? "bg-income-soft text-income-strong"
              : "bg-expense-soft text-expense-strong",
          )}
        >
          <Icon className="size-[18px]" />
        </span>
      </div>
      <p
        title={formattedAmount}
        className="mt-4 min-w-0 truncate text-[clamp(1.25rem,3vw_+_0.5rem,1.5rem)] font-semibold leading-tight tracking-tight tabular-nums text-ink"
      >
        {formattedAmount}
      </p>
    </article>
  );
}
