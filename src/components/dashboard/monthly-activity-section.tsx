"use client";

import { ChartColumn } from "lucide-react";
import { useState } from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import { cardClassName } from "@/components/ui/card";
import { isZeroAmount } from "@/lib/currency";
import { formatMonthRange } from "@/lib/date";
import { cn } from "@/lib/utils";

import { useDashboard } from "./dashboard-provider";
import { ChartPlotSkeleton } from "./dashboard-skeletons";
import { MonthlyActivityChart } from "./monthly-activity-chart";
import { SectionError } from "./section-error";
import { YearSelector } from "./year-selector";

/**
 * Monthly income vs expenses card.
 * Current year shows only elapsed months (future zero months are filtered out);
 * past years show all twelve. The sub-header names the actual period, e.g.
 * "Jan – Dec 2026" or "Jan – Jul 2026" for the current year.
 */
export function MonthlyActivitySection() {
  const {
    year,
    years,
    visibleMonths,
    monthlyLoading,
    monthlyError,
    changeYear,
    retryMonthly,
  } = useDashboard();

  const currency = useCurrency();
  const [currentMonth] = useState(() => new Date().getMonth() + 1);
  const currentYear = years[0];
  const isCurrentYear = year === currentYear;
  const lastMonth = isCurrentYear ? currentMonth : 12;
  const periodLabel = formatMonthRange(1, lastMonth, year);
  const skeletonMonths = isCurrentYear ? currentMonth : 12;

  // While refreshing with data still on screen, keep the chart; only show the
  // full skeleton when there is nothing to display for the selected year yet.
  const showSkeleton = monthlyLoading && visibleMonths.length === 0;
  const hasActivity = visibleMonths.some(
    (month) => !isZeroAmount(month.totalIncome) || !isZeroAmount(month.totalExpenses),
  );

  return (
    <section
      aria-labelledby="monthly-activity-title"
      className={cn(cardClassName, "p-5 sm:p-6")}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2
            id="monthly-activity-title"
            className="text-base font-semibold text-ink sm:text-[17px]"
          >
            Monthly Activity
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            {periodLabel}
            <span className="text-ink-secondary"> · Amounts in {currency.code}</span>
          </p>
        </div>
        <YearSelector year={year} years={years} pending={monthlyLoading} onChange={changeYear} />
      </div>

      <div className="mt-5">
        {monthlyError ? (
          <SectionError
            title="Couldn't load monthly activity"
            message={monthlyError}
            onRetry={retryMonthly}
          />
        ) : showSkeleton ? (
          <ChartPlotSkeleton months={skeletonMonths} />
        ) : !hasActivity ? (
          <div className="flex h-52 flex-col items-center justify-center gap-3 text-center md:h-64">
            <span
              aria-hidden="true"
              className="flex size-11 items-center justify-center rounded-full bg-subtle-strong text-ink-secondary"
            >
              <ChartColumn className="size-5" />
            </span>
            <p className="text-sm text-ink-secondary">No activity to show for {year}.</p>
          </div>
        ) : (
          <MonthlyActivityChart months={visibleMonths} />
        )}
      </div>
    </section>
  );
}
