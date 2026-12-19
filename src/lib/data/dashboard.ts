import type { MonthlySummary } from "@/lib/api/types";

/** Calendar year helpers for the dashboard monthly-activity chart. */

/** How many years before the current year the year selector offers. */
export const YEAR_SELECTOR_YEARS_BACK = 4;

/**
 * Years offered by the year selector: the current year and the previous four,
 * newest first. Never includes future years.
 */
export function getAvailableYears(now: Date): number[] {
  const currentYear = now.getFullYear();
  return Array.from(
    { length: YEAR_SELECTOR_YEARS_BACK + 1 },
    (_, index) => currentYear - index,
  );
}

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

/**
 * The backend returns future months with zero values for the current year.
 * Keep only elapsed months for the current year; past years show every month
 * returned. Never present future months as completed zero-activity months.
 * Calendar parts come from the user's local clock, matching the local dates
 * sent to the API.
 */
export function getVisibleMonths(
  months: MonthlySummary[],
  year: number,
  now: Date,
): MonthlySummary[] {
  const currentYear = now.getFullYear();
  if (year > currentYear) return [];
  if (year < currentYear) return months;
  const currentMonth = now.getMonth() + 1;
  return months.filter((month) => month.year === year && month.month <= currentMonth);
}
