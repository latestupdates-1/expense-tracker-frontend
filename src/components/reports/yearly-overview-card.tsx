"use client";

import {
  ChartColumn,
  ChevronDown,
  Minus,
  Plus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useId, useState } from "react";

import { ChartPlotSkeleton } from "@/components/dashboard/dashboard-skeletons";
import { MonthlyActivityChart } from "@/components/dashboard/monthly-activity-chart";
import { SectionError } from "@/components/dashboard/section-error";
import { YearSelector } from "@/components/dashboard/year-selector";
import { useCurrency } from "@/components/layout/currency-provider";
import { cardClassName } from "@/components/ui/card";
import type { MonthlySummary } from "@/lib/api/types";
import { formatMonthName, formatMonthRange } from "@/lib/date";
import {
  averageMinorUnits,
  formatSavingsRate,
  getSavingsRateTenths,
  type ChartMonthSelection,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

import {
  MonthlyBreakdownToggleSkeleton,
  YearlyInsightsSkeleton,
  YearlyStatsSkeleton,
} from "./reports-skeletons";

const EMPTY_VALUE = "\u2014";

interface TooltipLabelProps {
  label: string;
  tooltip: string;
  /** Align the tooltip to the right on desktop to stay inside the viewport. */
  align?: "left" | "right";
}

/**
 * Muted label that reveals an explanatory tooltip on hover, focus or tap.
 * The tooltip stays in the DOM and is linked with `aria-describedby`.
 */
function TooltipLabel({ label, tooltip, align = "left" }: TooltipLabelProps) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex min-w-0 items-center">
      <button
        type="button"
        aria-describedby={tooltipId}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        className="focus-ring inline-flex min-w-0 cursor-help items-center rounded-sm text-left underline decoration-ink-muted decoration-dotted underline-offset-2"
      >
        <span className="min-w-0 truncate md:whitespace-normal">{label}</span>
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-full z-30 mt-1.5 w-60 max-w-[calc(100vw-3rem)] rounded-lg border border-line bg-surface p-2.5 text-left text-xs font-normal leading-snug text-ink-secondary shadow-popover transition-opacity duration-150 motion-reduce:transition-none",
          align === "right" ? "left-0 md:left-auto md:right-0" : "left-0",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      >
        {tooltip}
      </span>
    </span>
  );
}

interface StatTileProps {
  label: string;
  value: string;
  icon: LucideIcon;
  iconClassName: string;
  tooltip?: string;
  tooltipAlign?: "left" | "right";
}

/**
 * Compact yearly KPI: a single-line row on mobile (label left, amount right)
 * and a tile from `md` up (icon chip + label above the amount).
 */
function StatTile({
  label,
  value,
  icon: Icon,
  iconClassName,
  tooltip,
  tooltipAlign,
}: StatTileProps) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-control border border-line bg-subtle px-3 py-2.5 md:flex-auto md:block md:p-3.5">
      <dt className="flex shrink-0 items-center gap-2 text-xs font-medium text-ink-secondary md:shrink">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full",
            iconClassName,
          )}
        >
          <Icon className="size-3.5" />
        </span>
        {tooltip ? (
          <TooltipLabel label={label} tooltip={tooltip} align={tooltipAlign} />
        ) : (
          <span className="whitespace-nowrap">{label}</span>
        )}
      </dt>
      <dd
        title={value}
        className="min-w-0 flex-1 truncate text-right text-[13px] font-semibold leading-tight tracking-tight tabular-nums text-ink sm:text-[15px] md:mt-2.5 md:flex-none md:text-left md:text-lg"
      >
        {value}
      </dd>
    </div>
  );
}

interface InsightStatProps {
  label: string;
  value: string | null;
  tooltip?: string;
}

function InsightStat({ label, value, tooltip }: InsightStatProps) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 md:block md:px-4 md:py-0.5 md:first:pl-0 md:last:pr-0">
      <dt className="min-w-0 text-xs text-ink-secondary">
        {tooltip ? <TooltipLabel label={label} tooltip={tooltip} /> : label}
      </dt>
      <dd
        className={cn(
          "min-w-0 break-words text-right text-sm font-semibold tabular-nums md:mt-1 md:text-left",
          value === null ? "font-normal text-ink-secondary" : "text-ink",
        )}
      >
        {value ?? EMPTY_VALUE}
      </dd>
    </div>
  );
}

interface YearlyOverviewCardProps {
  year: number;
  /** Available years, newest first. Never includes future years. */
  years: number[];
  /** Elapsed months for the selected year (future zero months filtered out). */
  months: MonthlySummary[];
  /** Current local month (1–12) used for the current year's elapsed period. */
  currentMonth: number;
  /** Month currently applied to the category breakdown, if any. */
  selectedMonth: ChartMonthSelection | null;
  loading: boolean;
  error: string | null;
  onYearChange: (year: number) => void;
  /** Applies a month to the category period, or clears it back to year mode. */
  onMonthToggle: (selection: ChartMonthSelection | null) => void;
  onRetry: () => void;
}

/**
 * Yearly income, expense and net cash flow overview with insights, the monthly
 * activity chart and a collapsible monthly breakdown table. The current year
 * shows only elapsed months; past years show all twelve. All money arithmetic
 * runs on BigInt minor units through the shared currency helpers.
 */
export function YearlyOverviewCard({
  year,
  years,
  months,
  currentMonth,
  selectedMonth,
  loading,
  error,
  onYearChange,
  onMonthToggle,
  onRetry,
}: YearlyOverviewCardProps) {
  const headingId = useId();
  const breakdownId = useId();
  const currency = useCurrency();
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const isCurrentYear = year === years[0];
  const elapsedMonths = isCurrentYear ? Math.max(1, currentMonth) : 12;
  const periodLabel = formatMonthRange(1, elapsedMonths, year);
  const skeletonMonths = elapsedMonths;

  const showSkeleton = loading && months.length === 0;

  const totalIncomeMinor = months.reduce(
    (sum, month) => sum + (currency.parseDecimalToMinorUnits(month.totalIncome) ?? 0n),
    0n,
  );
  const totalExpensesMinor = months.reduce(
    (sum, month) => sum + (currency.parseDecimalToMinorUnits(month.totalExpenses) ?? 0n),
    0n,
  );
  const netMinor = totalIncomeMinor - totalExpensesMinor;
  const hasActivity = totalIncomeMinor !== 0n || totalExpensesMinor !== 0n;

  const incomeLabel = currency.formatMinorUnits(totalIncomeMinor, {
    signDisplay: "always",
  });
  const expensesLabel =
    totalExpensesMinor > 0n
      ? currency.formatMinorUnits(-totalExpensesMinor)
      : currency.formatMinorUnits(totalExpensesMinor);
  const netLabel = currency.formatSignedMinorUnits(netMinor);

  /* Insights */
  const averageValue =
    elapsedMonths > 0 && totalExpensesMinor > 0n
      ? currency.formatMinorUnits(averageMinorUnits(totalExpensesMinor, elapsedMonths))
      : null;
  const savingsTenths = getSavingsRateTenths(totalIncomeMinor, totalExpensesMinor);
  const savingsValue = savingsTenths === null ? null : formatSavingsRate(savingsTenths);

  let highestMonth: { name: string; amountMinor: bigint } | null = null;
  for (const month of months) {
    const expenses = currency.parseDecimalToMinorUnits(month.totalExpenses) ?? 0n;
    if (expenses > 0n && (highestMonth === null || expenses > highestMonth.amountMinor)) {
      highestMonth = { name: formatMonthName(month.month), amountMinor: expenses };
    }
  }
  const highestValue = highestMonth
    ? `${highestMonth.name} · ${currency.formatMinorUnits(highestMonth.amountMinor)}`
    : null;

  /* Monthly breakdown cells */
  function incomeCell(minor: bigint): { label: string; muted: boolean } {
    if (minor === 0n) return { label: EMPTY_VALUE, muted: true };
    return {
      label: currency.formatMinorUnits(minor, { signDisplay: "always" }),
      muted: false,
    };
  }

  function expenseCell(minor: bigint): { label: string; muted: boolean } {
    if (minor === 0n) return { label: EMPTY_VALUE, muted: true };
    return { label: currency.formatMinorUnits(-minor), muted: false };
  }

  function netCell(minor: bigint): { label: string; muted: boolean } {
    if (minor === 0n) return { label: EMPTY_VALUE, muted: true };
    return { label: currency.formatSignedMinorUnits(minor), muted: false };
  }

  function toggleMonth(month: MonthlySummary) {
    const isSelected =
      selectedMonth !== null &&
      selectedMonth.year === month.year &&
      selectedMonth.month === month.month;
    onMonthToggle(
      isSelected ? null : { year: month.year, month: month.month },
    );
  }

  const totalIncomeBreakdown = incomeCell(totalIncomeMinor);
  const totalExpensesBreakdown = expenseCell(totalExpensesMinor);
  const totalNetBreakdown = netCell(netMinor);

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={showSkeleton || undefined}
      className={cn(cardClassName, "p-4 md:p-6")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={headingId}
            className="text-base font-semibold text-ink sm:text-[17px]"
          >
            Yearly Overview
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            {periodLabel}
            <span aria-hidden="true" className="mx-1.5 text-ink-muted">
              ·
            </span>
            <span className="text-xs">Amounts in {currency.code}</span>
          </p>
        </div>
        <YearSelector
          year={year}
          years={years}
          pending={loading}
          onChange={onYearChange}
        />
      </div>

      {error ? (
        <div className="mt-4">
          <SectionError
            title="Couldn't load yearly overview"
            message={error}
            onRetry={onRetry}
          />
        </div>
      ) : showSkeleton ? (
        <div className="mt-4">
          <span role="status" className="sr-only">
            Loading yearly overview…
          </span>
          <div aria-hidden="true">
            <YearlyStatsSkeleton />
            <YearlyInsightsSkeleton />
            <div className="mt-4">
              <ChartPlotSkeleton months={skeletonMonths} />
            </div>
            <MonthlyBreakdownToggleSkeleton />
          </div>
        </div>
      ) : (
        <>
          <dl className="mt-4 flex flex-col gap-2.5 md:flex-row md:flex-wrap md:gap-3">
            <StatTile
              label="Total Income"
              value={incomeLabel}
              icon={Plus}
              iconClassName="bg-income-soft text-income-strong"
            />
            <StatTile
              label="Total Expenses"
              value={expensesLabel}
              icon={Minus}
              iconClassName="bg-expense-soft text-expense-strong"
            />
            <StatTile
              label="Net cash flow"
              value={netLabel}
              icon={Wallet}
              iconClassName="bg-subtle-strong text-ink-secondary"
              tooltip="Income minus expenses for the year. This is cash flow, not your account balance."
              tooltipAlign="right"
            />
          </dl>

          {!hasActivity ? (
            <div className="flex h-52 flex-col items-center justify-center gap-3 text-center md:h-64">
              <span
                aria-hidden="true"
                className="flex size-11 items-center justify-center rounded-full bg-subtle-strong text-ink-secondary"
              >
                <ChartColumn className="size-5" />
              </span>
              <p className="text-sm text-ink-secondary">
                No activity recorded for {year}.
              </p>
            </div>
          ) : (
            <>
              <dl className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
                <InsightStat label="Avg. monthly spending" value={averageValue} />
                <InsightStat
                  label="Savings rate"
                  value={savingsValue}
                  tooltip="Share of your income left after expenses."
                />
                <InsightStat label="Highest-spending month" value={highestValue} />
              </dl>

              <div className="mt-4">
                <MonthlyActivityChart
                  months={months}
                  selectedMonth={selectedMonth}
                  onMonthToggle={onMonthToggle}
                />
              </div>

              <div className="mt-4 border-t border-line pt-2">
                <button
                  type="button"
                  aria-expanded={breakdownOpen}
                  aria-controls={breakdownId}
                  onClick={() => setBreakdownOpen((open) => !open)}
                  className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-medium text-brand-strong underline-offset-2 transition-colors duration-150 hover:text-brand-strong-hover hover:underline sm:min-h-9"
                >
                  {breakdownOpen ? "Hide monthly breakdown" : "Show monthly breakdown"}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 transition-transform duration-150 motion-reduce:transition-none",
                      breakdownOpen && "rotate-180",
                    )}
                  />
                </button>

                <div id={breakdownId} hidden={!breakdownOpen} className="mt-1">
                  {/* Desktop / tablet table (640px and up) */}
                  <table className="hidden w-full border-collapse text-sm sm:table">
                    <caption className="sr-only">
                      Monthly income, expenses and net for {year}
                    </caption>
                    <thead>
                      <tr className="border-b border-line text-xs text-ink-secondary">
                        <th scope="col" className="py-2 pr-3 text-left font-medium">
                          Month
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          Income
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          Expenses
                        </th>
                        <th scope="col" className="py-2 pl-2 text-right font-medium">
                          Net
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {months.map((month) => {
                        const incomeMinor =
                          currency.parseDecimalToMinorUnits(month.totalIncome) ?? 0n;
                        const expensesMinor =
                          currency.parseDecimalToMinorUnits(month.totalExpenses) ?? 0n;
                        const net = incomeMinor - expensesMinor;
                        const income = incomeCell(incomeMinor);
                        const expenses = expenseCell(expensesMinor);
                        const netValue = netCell(net);
                        const isSelected =
                          selectedMonth !== null &&
                          selectedMonth.year === month.year &&
                          selectedMonth.month === month.month;

                        return (
                          <tr
                            key={month.month}
                            onClick={() => toggleMonth(month)}
                            className={cn(
                              "cursor-pointer transition-colors duration-150 motion-reduce:transition-none",
                              isSelected ? "bg-brand-soft" : "hover:bg-subtle",
                            )}
                          >
                            <th scope="row" className="py-3 pr-3 text-left font-normal">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleMonth(month);
                                }}
                                aria-label={`Show categories for ${formatMonthName(month.month)}`}
                                className={cn(
                                  "focus-ring rounded-sm text-left text-sm",
                                  isSelected
                                    ? "font-semibold text-brand-strong"
                                    : "font-medium text-ink",
                                )}
                              >
                                {formatMonthName(month.month)}
                              </button>
                            </th>
                            <td
                              className={cn(
                                "px-2 py-3 text-right tabular-nums",
                                income.muted ? "text-ink-secondary" : "text-ink",
                              )}
                            >
                              {income.label}
                            </td>
                            <td
                              className={cn(
                                "px-2 py-3 text-right tabular-nums",
                                expenses.muted ? "text-ink-secondary" : "text-ink",
                              )}
                            >
                              {expenses.label}
                            </td>
                            <td
                              className={cn(
                                "py-3 pl-2 text-right tabular-nums",
                                netValue.muted ? "text-ink-secondary" : "text-ink",
                              )}
                            >
                              {netValue.label}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-line font-semibold text-ink">
                        <th scope="row" className="py-3 pr-3 text-left">
                          Total
                        </th>
                        <td
                          className={cn(
                            "px-2 py-3 text-right tabular-nums",
                            totalIncomeBreakdown.muted
                              ? "text-ink-secondary"
                              : "text-ink",
                          )}
                        >
                          {totalIncomeBreakdown.label}
                        </td>
                        <td
                          className={cn(
                            "px-2 py-3 text-right tabular-nums",
                            totalExpensesBreakdown.muted
                              ? "text-ink-secondary"
                              : "text-ink",
                          )}
                        >
                          {totalExpensesBreakdown.label}
                        </td>
                        <td
                          className={cn(
                            "py-3 pl-2 text-right tabular-nums",
                            totalNetBreakdown.muted ? "text-ink-secondary" : "text-ink",
                          )}
                        >
                          {totalNetBreakdown.label}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Two-line rows below 640px */}
                  <ul className="divide-y divide-line sm:hidden">
                    {months.map((month) => {
                      const incomeMinor =
                        currency.parseDecimalToMinorUnits(month.totalIncome) ?? 0n;
                      const expensesMinor =
                        currency.parseDecimalToMinorUnits(month.totalExpenses) ?? 0n;
                      const net = incomeMinor - expensesMinor;
                      const income = incomeCell(incomeMinor);
                      const expenses = expenseCell(expensesMinor);
                      const netValue = netCell(net);
                      const isSelected =
                        selectedMonth !== null &&
                        selectedMonth.year === month.year &&
                        selectedMonth.month === month.month;

                      return (
                        <li key={month.month}>
                          <button
                            type="button"
                            onClick={() => toggleMonth(month)}
                            aria-label={`Show categories for ${formatMonthName(month.month)}`}
                            className={cn(
                              "focus-ring flex min-h-11 w-full flex-col justify-center gap-1 px-1 py-2.5 text-left transition-colors duration-150 motion-reduce:transition-none",
                              isSelected ? "bg-brand-soft" : "hover:bg-subtle",
                            )}
                          >
                            <span className="flex items-center justify-between gap-3">
                              <span
                                className={cn(
                                  "shrink-0 text-sm",
                                  isSelected
                                    ? "font-semibold text-brand-strong"
                                    : "font-medium text-ink",
                                )}
                              >
                                {formatMonthName(month.month)}
                              </span>
                              <span
                                title={netValue.label}
                                className={cn(
                                  "min-w-0 truncate text-right text-sm font-medium tabular-nums",
                                  netValue.muted ? "text-ink-secondary" : "text-ink",
                                )}
                              >
                                {netValue.label}
                              </span>
                            </span>
                            <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-secondary">
                              <span className="max-w-full break-words">
                                Income{" "}
                                <span className="tabular-nums">{income.label}</span>
                              </span>
                              <span className="max-w-full break-words">
                                Expenses{" "}
                                <span className="tabular-nums">{expenses.label}</span>
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                    <li className="flex flex-col gap-1 px-1 py-2.5 text-sm font-semibold text-ink">
                      <span className="flex items-center justify-between gap-3">
                        <span>Total</span>
                        <span
                          title={totalNetBreakdown.label}
                          className={cn(
                            "min-w-0 truncate text-right tabular-nums",
                            totalNetBreakdown.muted && "text-ink-secondary",
                          )}
                        >
                          {totalNetBreakdown.label}
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-normal text-ink-secondary">
                        <span className="max-w-full break-words">
                          Income{" "}
                          <span className="tabular-nums">
                            {totalIncomeBreakdown.label}
                          </span>
                        </span>
                        <span className="max-w-full break-words">
                          Expenses{" "}
                          <span className="tabular-nums">
                            {totalExpensesBreakdown.label}
                          </span>
                        </span>
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
