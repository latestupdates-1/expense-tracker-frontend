"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";

import { cardClassName } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { AvailableBalanceCard } from "./available-balance-card";
import { useDashboard } from "./dashboard-provider";
import { BalanceCardSkeleton, MonthlySummaryCardSkeleton } from "./dashboard-skeletons";
import { MonthlySummaryCard } from "./monthly-summary-card";
import { SectionError } from "./section-error";

/**
 * Balance overview plus the two current-month summary cards.
 * All three cards come from the summary endpoint, so they load and retry
 * together; each card renders its own loading or error state in place.
 */
export function SummarySection() {
  const { summary, summaryLoading, summaryError, retrySummary } = useDashboard();
  const showSkeleton = summaryLoading && !summary;

  return (
    <div className="space-y-4">
      {summaryError ? (
        <div className={cn(cardClassName, "p-5 sm:p-6")}>
          <SectionError
            title="Couldn't load your balance"
            message={summaryError}
            onRetry={retrySummary}
          />
        </div>
      ) : showSkeleton || !summary ? (
        <BalanceCardSkeleton />
      ) : (
        <AvailableBalanceCard balance={summary.balance} />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {summaryError ? (
          <>
            <div className={cn(cardClassName, "p-5 sm:p-6")}>
              <SectionError
                title="Couldn't load monthly income"
                message={summaryError}
                onRetry={retrySummary}
                stacked
              />
            </div>
            <div className={cn(cardClassName, "p-5 sm:p-6")}>
              <SectionError
                title="Couldn't load monthly expenses"
                message={summaryError}
                onRetry={retrySummary}
                stacked
              />
            </div>
          </>
        ) : showSkeleton || !summary ? (
          <>
            <MonthlySummaryCardSkeleton />
            <MonthlySummaryCardSkeleton />
          </>
        ) : (
          <>
            <MonthlySummaryCard
              title="Monthly Income"
              amount={summary.monthlyIncome}
              tone="income"
              icon={ArrowDownLeft}
            />
            <MonthlySummaryCard
              title="Monthly Expenses"
              amount={summary.monthlyExpenses}
              tone="expense"
              icon={ArrowUpRight}
            />
          </>
        )}
      </div>
    </div>
  );
}
