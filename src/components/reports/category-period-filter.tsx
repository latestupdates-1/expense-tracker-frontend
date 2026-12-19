"use client";

import { CalendarDays, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DateRangeFilter,
  DateRangePanel,
  type DateRangePreset,
} from "@/components/ui/date-range-filter";
import {
  categoryPeriodFromPresetKey,
  formatCategoryPeriodTriggerLabel,
  getActiveCategoryPeriodPresetKey,
  getCategoryPeriodPresets,
  getCategoryPeriodRange,
  isDefaultCategoryPeriod,
  type CategoryPeriod,
  type ReportDateRange,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

interface CategoryPeriodSheetProps {
  period: CategoryPeriod;
  range: ReportDateRange;
  presets: ReadonlyArray<DateRangePreset>;
  onApply: (period: CategoryPeriod) => void;
  onClose: () => void;
}

/**
 * Mobile period picker bottom sheet (below `md`). Presets apply immediately
 * and close the sheet; a custom From/To range uses the pinned footer Apply
 * button. Escape, the close button and a backdrop tap dismiss it.
 */
function CategoryPeriodSheet({
  period,
  range,
  presets,
  onApply,
  onClose,
}: CategoryPeriodSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idPrefix = useId();
  const titleId = `${idPrefix}-title`;
  const [draftFrom, setDraftFrom] = useState(range.startDate);
  const [draftTo, setDraftTo] = useState(range.endDate);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  const customValid = Boolean(draftFrom && draftTo && draftFrom <= draftTo);

  function handleApplyCustom() {
    if (!customValid) return;
    onApply({ mode: "custom", from: draftFrom, to: draftTo });
  }

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className={cn(
        "fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[88dvh] flex-col overflow-hidden rounded-t-card rounded-b-none border-x border-t border-line bg-surface p-0 text-ink shadow-dialog",
        "open:flex animate-sheet-in backdrop:animate-fade-in backdrop:bg-overlay",
        "motion-reduce:animate-none",
      )}
    >
      <div
        aria-hidden="true"
        className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong"
      />

      <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-2">
        <h2 id={titleId} className="text-base font-semibold text-ink">
          Spending period
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close spending period"
          className="focus-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
        >
          <X className="size-[18px]" aria-hidden="true" />
        </button>
      </header>

      <div className="flex min-h-0 flex-auto flex-col overflow-y-auto px-5 pb-5 pt-1">
        <DateRangePanel
          draftFrom={draftFrom}
          draftTo={draftTo}
          presets={presets}
          activePresetKey={getActiveCategoryPeriodPresetKey(period)}
          touchFriendly
          onDraftChange={(patch) => {
            if (patch.from !== undefined) setDraftFrom(patch.from);
            if (patch.to !== undefined) setDraftTo(patch.to);
          }}
          onSelectPreset={(preset) => {
            const next = categoryPeriodFromPresetKey(preset.key);
            if (next) onApply(next);
          }}
        />
      </div>

      <div className="shrink-0 border-t border-line px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
        <Button
          type="button"
          onClick={handleApplyCustom}
          disabled={!customValid}
          className="h-11 w-full"
        >
          Apply
        </Button>
      </div>
    </dialog>
  );
}

interface CategoryPeriodFilterProps {
  /** Selected year, used by the default `Selected year (<year>)` preset. */
  year: number;
  period: CategoryPeriod;
  now: Date;
  onChange: (period: CategoryPeriod) => void;
}

/**
 * Period picker for the spending-by-category card. From `md` up it reuses the
 * shared `DateRangeFilter` popover; below `md` a full-width trigger opens the
 * bottom sheet. The trigger label always names the active period and picks up
 * the shared subtle green tint whenever the period is not the default year.
 */
export function CategoryPeriodFilter({
  year,
  period,
  now,
  onChange,
}: CategoryPeriodFilterProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const presets = useMemo(() => getCategoryPeriodPresets(year, now), [year, now]);
  const range = useMemo(
    () => getCategoryPeriodRange(period, year, now),
    [period, year, now],
  );

  const triggerLabel = formatCategoryPeriodTriggerLabel(period, year, now);
  const isActive = !isDefaultCategoryPeriod(period);
  const activePresetKey = getActiveCategoryPeriodPresetKey(period);

  function closeSheet() {
    setSheetOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus({ preventScroll: true });
    });
  }

  return (
    <>
      <DateRangeFilter
        className="hidden md:block"
        from={range.startDate}
        to={range.endDate}
        activeLabel={triggerLabel}
        triggerLabel={triggerLabel}
        active={isActive}
        activePresetKey={activePresetKey}
        triggerAriaLabel={`Spending period: ${triggerLabel}`}
        presets={presets}
        onApplyRange={({ from, to, presetKey }) => {
          if (presetKey) {
            const next = categoryPeriodFromPresetKey(presetKey);
            if (next) onChange(next);
            return;
          }
          if (from && to && from <= to) {
            onChange({ mode: "custom", from, to });
          }
        }}
      />

      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        aria-label={`Spending period: ${triggerLabel}`}
        onClick={() => setSheetOpen(true)}
        className={cn(
          "focus-ring inline-flex h-11 w-full items-center gap-2 rounded-input border px-3 text-sm font-medium transition-colors duration-150 md:hidden",
          isActive
            ? "border-brand/50 bg-brand-soft text-ink hover:border-brand/70"
            : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
        )}
      >
        <CalendarDays
          className={cn(
            "size-4 shrink-0",
            isActive ? "text-brand-strong" : "text-ink-secondary",
          )}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-left">{triggerLabel}</span>
        <ChevronDown className="size-4 shrink-0 text-ink-secondary" aria-hidden="true" />
      </button>

      {sheetOpen ? (
        <CategoryPeriodSheet
          period={period}
          range={range}
          presets={presets}
          onApply={(next) => {
            onChange(next);
            closeSheet();
          }}
          onClose={closeSheet}
        />
      ) : null}
    </>
  );
}
