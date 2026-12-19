"use client";

import { useEffect, useRef, useState } from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import type { MonthlySummary } from "@/lib/api/types";
import { formatCompactNumber } from "@/lib/currency";
import { formatMonthName, formatMonthShort } from "@/lib/date";
import type { ChartMonthSelection } from "@/lib/reports";
import { cn } from "@/lib/utils";

const GRID_INTERVALS = 4;
const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] as const;

/** Rounds a raw axis step up to a readable value (1, 1.5, 2, 2.5, … × 10ⁿ). */
function niceStep(rawStep: number): number {
  if (rawStep <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const nice = NICE_STEPS.find((candidate) => candidate >= normalized - 1e-9) ?? 10;
  return nice * magnitude;
}

/**
 * Axis maximum and tick values derived from the tallest bar.
 * Numbers are used for pixel scale only; all displayed money comes from the
 * decimal strings via the shared currency helpers.
 */
function computeScale(months: MonthlySummary[]): { ticks: number[]; max: number } {
  const peak = months.reduce(
    (highest, month) =>
      Math.max(highest, Number(month.totalIncome) || 0, Number(month.totalExpenses) || 0),
    0,
  );
  const step = peak > 0 ? niceStep(peak / GRID_INTERVALS) : 25;
  const max = step * GRID_INTERVALS;
  const ticks = Array.from({ length: GRID_INTERVALS + 1 }, (_, index) => index * step);
  return { ticks, max };
}

function barHeight(value: number, max: number): string {
  if (!(value > 0) || !(max > 0)) return "0%";
  const percentage = Math.min(100, (value / max) * 100);
  // Keep tiny non-zero values visible without letting them look like a real bar.
  return `max(3px, ${percentage}%)`;
}

interface MonthlyActivityChartProps {
  months: MonthlySummary[];
  /** Selected month when the chart drives the category period (Reports page). */
  selectedMonth?: ChartMonthSelection | null;
  /**
   * Called when a month is activated by mouse click, keyboard or the touch
   * tooltip's "Show categories" action. Activating the selected month again
   * emits `null` to clear the selection. Omit it where months are informational
   * only (Dashboard).
   */
  onMonthToggle?: (selection: ChartMonthSelection | null) => void;
}

/**
 * Grouped bar chart of monthly income (green) vs expenses (red).
 *
 * The visual layer (grid, ticks, bands and bars) is a single `role="img"` with
 * a summary label. A transparent layer of month buttons sits on top so each
 * month is hoverable, focusable and tappable without nesting controls inside
 * the image. On touch, the first tap opens the tooltip and its "Show
 * categories" button applies the month. A visually hidden table carries the
 * exact figures for screen readers.
 */
export function MonthlyActivityChart({
  months,
  selectedMonth = null,
  onMonthToggle,
}: MonthlyActivityChartProps) {
  const currency = useCurrency();
  const { ticks, max } = computeScale(months);
  const lastIndex = months.length - 1;
  const chartYear = months[0]?.year ?? "";
  const chartRef = useRef<HTMLDivElement>(null);
  const lastPointerTypeRef = useRef<string>("mouse");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  // Dismiss a tap-opened tooltip when tapping elsewhere or pressing Escape.
  useEffect(() => {
    if (activeIndex === null) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Element && !target.closest("[data-chart-month]")) {
        setActiveIndex(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const focused = document.activeElement;
      const focusWasInTooltip =
        focused instanceof Element && Boolean(focused.closest("[data-chart-tooltip]"));
      setActiveIndex(null);
      if (focusWasInTooltip) {
        chartRef.current
          ?.querySelector<HTMLButtonElement>(
            `[data-chart-month-button="${activeIndex}"]`,
          )
          ?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeIndex]);

  const totalIncomeMinor = months.reduce(
    (sum, month) => sum + (currency.parseDecimalToMinorUnits(month.totalIncome) ?? 0n),
    0n,
  );
  const totalExpensesMinor = months.reduce(
    (sum, month) => sum + (currency.parseDecimalToMinorUnits(month.totalExpenses) ?? 0n),
    0n,
  );
  const chartSummary = `Monthly income and expenses for ${chartYear}: total income ${currency.formatMinorUnits(totalIncomeMinor)}, total expenses ${currency.formatMinorUnits(totalExpensesMinor)}, net ${currency.formatSignedMinorUnits(totalIncomeMinor - totalExpensesMinor)}. Exact figures are available in the accompanying data table.`;

  return (
    <figure className="m-0">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full bg-income" />
          Income
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full bg-expense" />
          Expenses
        </span>
      </div>

      <div ref={chartRef} className="relative mt-4 h-52 md:h-64">
        {/* Visual layer: grid lines, axis labels, bands and bars */}
        <div
          role="img"
          aria-label={chartSummary}
          className="pointer-events-none absolute inset-0"
        >
          {ticks.map((tick) => (
            <div
              key={tick}
              aria-hidden="true"
              className="absolute left-10 right-1 sm:left-12"
              style={{ top: `${max > 0 ? ((max - tick) / max) * 100 : 0}%` }}
            >
              <span className="absolute right-full mr-1.5 w-8 -translate-y-1/2 text-right text-[10px] leading-none tabular-nums text-ink-secondary sm:text-[11px]">
                {formatCompactNumber(tick)}
              </span>
              <div className={cn("h-px w-full", tick === 0 ? "bg-line-strong" : "bg-line")} />
            </div>
          ))}

          <div className="absolute inset-y-0 left-10 right-1 flex items-stretch sm:left-12">
            {months.map((month, index) => {
              const income = Number(month.totalIncome) || 0;
              const expenses = Number(month.totalExpenses) || 0;
              const isSelected =
                selectedMonth !== null &&
                selectedMonth.year === month.year &&
                selectedMonth.month === month.month;
              const bandVisible = activeIndex === index || isSelected;

              return (
                <div
                  key={month.month}
                  className="relative flex h-full min-w-0 flex-1 items-end justify-center"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-0.5 inset-y-0 rounded-lg transition-colors duration-150 motion-reduce:transition-none",
                      bandVisible ? "bg-subtle" : "bg-transparent",
                    )}
                  />
                  <span
                    aria-hidden="true"
                    className="relative min-w-0 flex-1 max-w-2.5 rounded-t-[3px] bg-income transition-[height] duration-300 ease-out motion-reduce:transition-none md:max-w-3.5"
                    style={{ height: barHeight(income, max) }}
                  />
                  <span
                    aria-hidden="true"
                    className="relative min-w-0 flex-1 max-w-2.5 rounded-t-[3px] bg-expense transition-[height] duration-300 ease-out motion-reduce:transition-none md:max-w-3.5"
                    style={{ height: barHeight(expenses, max) }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Interactive layer: transparent month buttons + tooltips */}
        <div className="absolute inset-y-0 left-10 right-1 flex items-stretch sm:left-12">
          {months.map((month, index) => {
            const monthLabel = `${formatMonthName(month.month)} ${month.year}`;
            const incomeMinor =
              currency.parseDecimalToMinorUnits(month.totalIncome) ?? 0n;
            const expensesMinor =
              currency.parseDecimalToMinorUnits(month.totalExpenses) ?? 0n;
            const net = incomeMinor - expensesMinor;
            const incomeLabel = currency.formatMinorUnits(incomeMinor, {
              signDisplay: "always",
            });
            const expensesLabel = currency.formatMinorUnits(-expensesMinor);
            const netLabel = currency.formatSignedMinorUnits(net);
            const isSelected =
              selectedMonth !== null &&
              selectedMonth.year === month.year &&
              selectedMonth.month === month.month;
            const tooltipVisible = activeIndex === index;
            const tooltipAlignment =
              index <= 1
                ? "left-0"
                : index >= lastIndex - 3
                  ? "right-0"
                  : "left-1/2 -translate-x-1/2";

            const monthAriaLabel = onMonthToggle
              ? `${monthLabel}: income ${incomeLabel}, expenses ${expensesLabel}, net ${netLabel}. ${
                  isSelected
                    ? "Selected. Activate to show the full year."
                    : "Activate to show categories for this month."
                }`
              : `${monthLabel}: income ${incomeLabel}, expenses ${expensesLabel}, net ${netLabel}`;

            function toggleMonth(allowDeselect: boolean) {
              if (!onMonthToggle) {
                setActiveIndex(index);
                return;
              }
              if (allowDeselect && isSelected) {
                onMonthToggle(null);
              } else {
                onMonthToggle({ year: month.year, month: month.month });
              }
            }

            return (
              <div
                key={month.month}
                data-chart-month=""
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={(event) => {
                  // Keep the tooltip while focus is inside (keyboard focus on
                  // the month button or the tooltip action); blur closes it.
                  if (event.currentTarget.contains(document.activeElement)) return;
                  setActiveIndex((current) =>
                    current === index ? null : current,
                  );
                }}
                onFocus={() => setActiveIndex(index)}
                onBlur={(event) => {
                  if (
                    !event.currentTarget.contains(
                      event.relatedTarget as Node | null,
                    )
                  ) {
                    setActiveIndex((current) =>
                      current === index ? null : current,
                    );
                  }
                }}
              >
                <button
                  type="button"
                  data-chart-month-button={index}
                  aria-label={monthAriaLabel}
                  aria-pressed={onMonthToggle ? isSelected : undefined}
                  onPointerDown={(event) => {
                    lastPointerTypeRef.current = event.pointerType;
                    if (event.pointerType !== "mouse") setActiveIndex(index);
                  }}
                  onClick={(event) => {
                    const isKeyboardActivation = event.detail === 0;
                    if (!isKeyboardActivation && lastPointerTypeRef.current !== "mouse") {
                      // Touch/pen: first tap only reveals the tooltip. The
                      // tooltip's "Show categories" button applies the month.
                      setActiveIndex(index);
                      return;
                    }
                    if (onMonthToggle) {
                      toggleMonth(true);
                    } else {
                      setActiveIndex(index);
                    }
                  }}
                  className="focus-ring relative h-full w-full rounded-lg"
                />

                {/* Tooltip: visual card; the button's aria-label carries the figures */}
                <div
                  data-chart-tooltip=""
                  className={cn(
                    // The transparent bottom padding bridges the gap to the
                    // column so the pointer can travel into the tooltip and
                    // click its action without triggering mouseleave.
                    "absolute bottom-full z-20 w-48 max-w-[calc(100vw-2rem)] pb-2 transition-opacity duration-150 motion-reduce:transition-none",
                    tooltipVisible
                      ? "visible opacity-100"
                      : "pointer-events-none invisible opacity-0",
                    tooltipAlignment,
                  )}
                >
                  <div className="rounded-xl border border-line bg-surface p-3 text-left shadow-popover">
                  <p aria-hidden="true" className="text-xs font-semibold text-ink">
                    {monthLabel}
                  </p>
                  <dl aria-hidden="true" className="mt-2 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="flex shrink-0 items-center gap-1.5 text-ink-secondary">
                        <span aria-hidden="true" className="size-2 rounded-full bg-income" />
                        Income
                      </dt>
                      <dd className="min-w-0 break-words text-right font-medium tabular-nums text-ink">
                        {incomeLabel}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="flex shrink-0 items-center gap-1.5 text-ink-secondary">
                        <span aria-hidden="true" className="size-2 rounded-full bg-expense" />
                        Expenses
                      </dt>
                      <dd className="min-w-0 break-words text-right font-medium tabular-nums text-ink">
                        {expensesLabel}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3 border-t border-line pt-1.5">
                      <dt className="flex shrink-0 items-center gap-1.5 text-ink-secondary">
                        <span aria-hidden="true" className="size-2 rounded-full bg-ink-muted" />
                        Net
                      </dt>
                      <dd
                        className={cn(
                          "min-w-0 break-words text-right font-medium tabular-nums",
                          net < 0n
                            ? "text-expense-strong"
                            : net > 0n
                              ? "text-income-strong"
                              : "text-ink",
                        )}
                      >
                        {netLabel}
                      </dd>
                    </div>
                  </dl>
                  {onMonthToggle && tooltipVisible ? (
                    <button
                      type="button"
                      onClick={() => {
                        toggleMonth(false);
                        setActiveIndex(index);
                      }}
                      className="focus-ring mt-2.5 flex h-11 w-full items-center justify-center rounded-control border border-line bg-surface px-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-line-strong hover:bg-subtle motion-reduce:transition-none sm:h-8"
                    >
                      {isSelected ? "Showing this month" : "Show categories"}
                    </button>
                  ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Horizontal axis labels — odd months are hidden on very narrow screens to avoid overlap */}
      <div aria-hidden="true" className="mt-2.5 flex pl-10 pr-1 sm:pl-12">
        {months.map((month, index) => {
          const short = formatMonthShort(month.month);
          const isSelected =
            selectedMonth !== null &&
            selectedMonth.year === month.year &&
            selectedMonth.month === month.month;
          return (
            <span
              key={month.month}
              className={cn(
                "min-w-0 flex-1 text-center text-[10px] leading-none tabular-nums sm:text-[11px]",
                isSelected
                  ? "font-semibold text-ink"
                  : "font-medium text-ink-secondary",
              )}
            >
              <span className={cn(index % 2 === 1 && "hidden min-[420px]:inline")}>
                {short}
              </span>
            </span>
          );
        })}
      </div>

      {/* Visually hidden data table: full figures without hovering */}
      <table className="sr-only">
        <caption>Monthly income, expenses and net for {chartYear}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Income</th>
            <th scope="col">Expenses</th>
            <th scope="col">Net</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month}>
              <th scope="row">
                {formatMonthName(month.month)} {month.year}
              </th>
              <td>{currency.formatCurrency(month.totalIncome)}</td>
              <td>{currency.formatCurrency(month.totalExpenses)}</td>
              <td>{currency.formatNetAmount(month.totalIncome, month.totalExpenses)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
