const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** "Thursday, December 17, 2026" in the user's local timezone. */
export function formatFullDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/**
 * Formats a `YYYY-MM-DD` calendar date as "Dec 17, 2026".
 * Parsed as UTC so the date never shifts by the viewer's timezone.
 */
export function formatTransactionDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day || month > 12) {
    return isoDate;
  }
  return `${MONTHS_SHORT[month - 1]} ${day}, ${year}`;
}

/**
 * Formats a `YYYY-MM-DD` calendar date as "Dec 17" (no year), for compact
 * controls whose accessible name carries the full date.
 */
export function formatTransactionDateShort(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day || month > 12) {
    return isoDate;
  }
  return `${MONTHS_SHORT[month - 1]} ${day}`;
}

export function formatMonthName(month: number): string {
  return MONTHS_LONG[month - 1] ?? "";
}

export function formatMonthShort(month: number): string {
  return MONTHS_SHORT[month - 1] ?? "";
}

/** "December 2026" */
export function formatMonthYear(month: number, year: number): string {
  return `${formatMonthName(month)} ${year}`;
}

/** "Jan – Dec 2026" */
export function formatMonthRange(firstMonth: number, lastMonth: number, year: number): string {
  return `${formatMonthShort(firstMonth)} – ${formatMonthShort(lastMonth)} ${year}`;
}

/** Local calendar date as `YYYY-MM-DD`, suitable for `<input type="date">`. */
export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
