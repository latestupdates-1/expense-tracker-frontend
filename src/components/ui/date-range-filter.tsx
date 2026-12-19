"use client";

import { CalendarDays, Check, ChevronDown } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { Button } from "@/components/ui/button";
import { formatTransactionDate } from "@/lib/date";
import { cn } from "@/lib/utils";

export interface DateRangePreset {
  key: string;
  label: string;
  /** Empty strings represent "All time" (no date bounds). */
  from: string;
  to: string;
}

interface DateRangePanelProps {
  draftFrom: string;
  draftTo: string;
  presets: ReadonlyArray<DateRangePreset>;
  /**
   * Key of the preset that represents the applied period. When omitted, the
   * highlighted preset is derived from the draft dates matching a preset.
   * `null` means no preset applies (for example a clicked chart month).
   */
  activePresetKey?: string | null;
  onDraftChange: (patch: { from?: string; to?: string }) => void;
  onSelectPreset: (preset: DateRangePreset) => void;
  /**
   * Renders the custom-range "Apply" button when provided. Omit it when the
   * enclosing surface (for example the mobile sheet) applies the draft itself.
   */
  onApplyCustom?: () => void;
  /** Disable the Apply button in addition to its built-in validity check. */
  applyDisabled?: boolean;
  /** Use 44px controls for touch surfaces such as the mobile bottom sheet. */
  touchFriendly?: boolean;
  className?: string;
}

const dateInputClassName =
  "focus-ring block w-full min-w-0 rounded-input border border-line bg-surface px-2.5 text-sm tabular-nums text-ink transition-colors duration-150 [color-scheme:light] hover:border-line-strong focus:border-brand";

function getDateError(from: string, to: string): string | null {
  if (!from && !to) return null;
  if (!from || !to) return "Choose both a start and end date";
  if (from > to) return "Start date must be before end date";
  return null;
}

/**
 * Preset list plus custom From/To inputs for a date range. Used inside the
 * desktop popover and the mobile filter sheet. Preset selection is delegated
 * to the caller so it can either apply immediately or update a draft.
 */
export function DateRangePanel({
  draftFrom,
  draftTo,
  presets,
  activePresetKey,
  onDraftChange,
  onSelectPreset,
  onApplyCustom,
  applyDisabled = false,
  touchFriendly = false,
  className,
}: DateRangePanelProps) {
  const errorId = useId();
  const fromId = useId();
  const toId = useId();
  const presetRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const error = getDateError(draftFrom, draftTo);
  const customValid = Boolean(draftFrom && draftTo && draftFrom <= draftTo);

  function movePresetFocus(index: number) {
    const count = presets.length;
    if (count === 0) return;
    const clamped = ((index % count) + count) % count;
    presetRefs.current[clamped]?.focus();
  }

  function handlePresetKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        movePresetFocus(index + 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        movePresetFocus(index - 1);
        break;
      case "Home":
        event.preventDefault();
        movePresetFocus(0);
        break;
      case "End":
        event.preventDefault();
        movePresetFocus(presets.length - 1);
        break;
      default:
        break;
    }
  }

  return (
    <div className={cn("min-w-0", className)}>
      <div role="group" aria-label="Date presets" className="space-y-0.5">
        {presets.map((preset, index) => {
          const datesMatch = preset.from === draftFrom && preset.to === draftTo;
          const selected =
            activePresetKey !== undefined
              ? activePresetKey === preset.key && datesMatch
              : datesMatch;
          return (
            <button
              key={preset.key}
              ref={(node) => {
                presetRefs.current[index] = node;
              }}
              type="button"
              aria-pressed={selected}
              data-date-preset={preset.key}
              onClick={() => onSelectPreset(preset)}
              onKeyDown={(event) => handlePresetKeyDown(event, index)}
              className={cn(
                "focus-ring flex w-full items-center justify-between gap-2 rounded-control px-2.5 text-left text-sm transition-colors duration-150 hover:bg-subtle",
                touchFriendly ? "h-11" : "h-9",
                selected ? "font-medium text-ink" : "text-ink-secondary hover:text-ink",
              )}
            >
              <span className="min-w-0 truncate">{preset.label}</span>
              {selected ? (
                <Check className="size-4 shrink-0 text-brand-strong" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="my-2.5 h-px bg-line" role="presentation" />

      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-ink-secondary">Custom range</p>
        <div>
          <label
            htmlFor={fromId}
            className="mb-1 block text-xs font-medium text-ink-secondary"
          >
            From
          </label>
          <input
            id={fromId}
            type="date"
            value={draftFrom}
            onChange={(event) => onDraftChange({ from: event.target.value })}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              dateInputClassName,
              touchFriendly ? "h-11" : "h-10",
              error && "border-expense/70 focus:border-expense",
            )}
          />
        </div>
        <div>
          <label
            htmlFor={toId}
            className="mb-1 block text-xs font-medium text-ink-secondary"
          >
            To
          </label>
          <input
            id={toId}
            type="date"
            value={draftTo}
            onChange={(event) => onDraftChange({ to: event.target.value })}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              dateInputClassName,
              touchFriendly ? "h-11" : "h-10",
              error && "border-expense/70 focus:border-expense",
            )}
          />
        </div>

        {error ? (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-expense-strong"
          >
            {error}
          </p>
        ) : null}

        {onApplyCustom ? (
          <Button
            type="button"
            size="sm"
            onClick={onApplyCustom}
            disabled={!customValid || applyDisabled}
            className="w-full"
          >
            Apply
          </Button>
        ) : null}
      </div>
    </div>
  );
}

interface DateRangeFilterProps {
  from: string;
  to: string;
  /** Short label shown on the trigger when a range is active. */
  activeLabel: string;
  presets: ReadonlyArray<DateRangePreset>;
  /**
   * Applies a preset (`presetKey` set) or custom range (`presetKey` omitted).
   * Callers that do not care about presets can ignore the extra key.
   */
  onApplyRange: (range: { from: string; to: string; presetKey?: string }) => void;
  /** Always show this label on the trigger instead of `activeLabel` / "Dates". */
  triggerLabel?: string;
  /**
   * Tint the trigger as active (non-default). Defaults to `Boolean(from && to)`
   * so Transactions keeps its all-time (empty range) neutral look.
   */
  active?: boolean;
  /** Overrides the trigger's accessible name and title. */
  triggerAriaLabel?: string;
  /** Forwarded to the panel; see `DateRangePanelProps.activePresetKey`. */
  activePresetKey?: string | null;
  className?: string;
}

/**
 * Desktop date-range trigger with a 280px popover: presets with a green check
 * for the active one, plus a validated custom range with an Apply button.
 * Escape or an outside click closes it; closing with the keyboard or after a
 * selection returns focus to the trigger.
 */
export function DateRangeFilter({
  from,
  to,
  activeLabel,
  presets,
  onApplyRange,
  triggerLabel,
  active,
  triggerAriaLabel,
  activePresetKey,
  className,
}: DateRangeFilterProps) {
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);

  const hasRange = Boolean(from && to);
  const isActive = active ?? hasRange;
  const displayLabel = triggerLabel ?? (hasRange ? activeLabel : "Dates");

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function openPopover() {
    setDraftFrom(from);
    setDraftTo(to);
    setOpen(true);
  }

  function closeAndFocusTrigger() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerClick() {
    if (open) {
      setOpen(false);
    } else {
      openPopover();
    }
  }

  function handleContainerKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!open) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeAndFocusTrigger();
      return;
    }

    // Pressing ArrowDown/ArrowUp on the trigger moves focus into the presets.
    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      event.target === triggerRef.current
    ) {
      event.preventDefault();
      const buttons = containerRef.current?.querySelectorAll<HTMLButtonElement>(
        "[data-date-preset]",
      );
      if (!buttons || buttons.length === 0) return;
      const selectedIndex = Array.from(buttons).findIndex(
        (button) => button.getAttribute("aria-pressed") === "true",
      );
      const targetIndex =
        event.key === "ArrowUp"
          ? selectedIndex > 0
            ? selectedIndex
            : buttons.length - 1
          : selectedIndex >= 0
            ? selectedIndex
            : 0;
      buttons[targetIndex]?.focus();
    }
  }

  const triggerDescription =
    triggerAriaLabel ??
    (hasRange
      ? `Date range filter: ${formatTransactionDate(from)} to ${formatTransactionDate(to)}`
      : "Date range filter");

  return (
    <div
      ref={containerRef}
      onKeyDown={handleContainerKeyDown}
      className={cn("relative shrink-0", className)}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={triggerDescription}
        title={triggerDescription}
        onClick={handleTriggerClick}
        className={cn(
          "focus-ring inline-flex h-11 items-center gap-2 rounded-input border px-3 text-sm font-medium transition-colors duration-150 sm:h-10",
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
        <span className="max-w-[11rem] truncate">{displayLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-ink-secondary transition-transform duration-150",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label="Date range"
          className="absolute right-0 top-full z-50 mt-1.5 w-[280px] max-w-[calc(100vw-2rem)] animate-fade-in rounded-xl border border-line bg-surface p-3 shadow-popover motion-reduce:animate-none"
        >
          <DateRangePanel
            draftFrom={draftFrom}
            draftTo={draftTo}
            presets={presets}
            activePresetKey={activePresetKey}
            onDraftChange={(patch) => {
              if (patch.from !== undefined) setDraftFrom(patch.from);
              if (patch.to !== undefined) setDraftTo(patch.to);
            }}
            onSelectPreset={(preset) => {
              onApplyRange({ from: preset.from, to: preset.to, presetKey: preset.key });
              closeAndFocusTrigger();
            }}
            onApplyCustom={() => {
              if (!draftFrom || !draftTo || draftFrom > draftTo) return;
              onApplyRange({ from: draftFrom, to: draftTo });
              closeAndFocusTrigger();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
