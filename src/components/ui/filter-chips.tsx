"use client";

import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export interface FilterChipItem {
  key: string;
  label: string;
  /** Accessible name for the remove button; defaults to `Remove filter: <label>`. */
  removeLabel?: string;
  onRemove: () => void;
}

interface FilterChipsProps {
  chips: FilterChipItem[];
  onClearAll?: () => void;
  /** Set false to hide the trailing "Clear all" action. Defaults to true. */
  showClearAll?: boolean;
  className?: string;
}

/**
 * Row of active-filter pills with per-chip remove buttons and a "Clear all"
 * action. Renders nothing when no filters are active; wraps on narrow screens.
 */
export function FilterChips({
  chips,
  onClearAll,
  showClearAll = true,
  className,
}: FilterChipsProps) {
  if (chips.length === 0) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex max-w-full items-center gap-1 rounded-full bg-subtle-strong py-0.5 pl-3 pr-1 text-[13px] font-medium text-ink"
        >
          <span className="min-w-0 truncate" title={chip.label}>
            {chip.label}
          </span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={chip.removeLabel ?? `Remove filter: ${chip.label}`}
            title="Remove filter"
            className="focus-ring relative inline-flex size-6 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors duration-150 after:absolute after:-inset-2.5 hover:bg-line hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
      {showClearAll && onClearAll ? (
        <button
          type="button"
          onClick={onClearAll}
          className="focus-ring ml-auto rounded-sm px-1 text-[13px] font-medium text-brand-strong underline-offset-2 transition-colors duration-150 hover:text-brand-strong-hover hover:underline"
        >
          Clear all
        </button>
      ) : null}
    </div>
  );
}
