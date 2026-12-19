"use client";

import { ChevronDown, LoaderCircle } from "lucide-react";

interface YearSelectorProps {
  year: number;
  /** Available years, newest first. Never includes future years. */
  years: number[];
  /** True while chart data for the chosen year is loading. */
  pending?: boolean;
  onChange: (year: number) => void;
}

/**
 * Compact controlled year picker for the monthly activity chart.
 * Shows all offered years (current + previous four); future years are never listed.
 */
export function YearSelector({ year, years, pending = false, onChange }: YearSelectorProps) {
  return (
    <div className="relative inline-flex shrink-0 items-center">
      <label htmlFor="activity-year" className="sr-only">
        Select year
      </label>
      <select
        id="activity-year"
        aria-label="Select year"
        value={year}
        disabled={pending}
        onChange={(event) => onChange(Number(event.target.value))}
        className="focus-ring h-11 w-24 appearance-none rounded-input border border-line bg-surface pl-3 pr-8 text-sm font-medium tabular-nums text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60 sm:h-9"
      >
        {years.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      {pending ? (
        <LoaderCircle
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 size-4 animate-spin text-ink-secondary motion-reduce:animate-none"
        />
      ) : (
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 size-4 text-ink-secondary"
        />
      )}
    </div>
  );
}
