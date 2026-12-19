"use client";

import type { LucideIcon } from "lucide-react";
import { useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

import { cn } from "@/lib/utils";

export interface SegmentedControlOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  /** Extra classes for the optional icon (for example to hide it on mobile). */
  iconClassName?: string;
  /** Semantic tone for the selected segment (icon + text colour only). */
  tone?: "income" | "expense";
}

interface SegmentedControlProps<T extends string> {
  /** Optional id for the radiogroup root (for example for programmatic focus). */
  id?: string;
  value: T;
  options: ReadonlyArray<SegmentedControlOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  /** Id of a visible label; takes precedence over `ariaLabel` when provided. */
  labelledBy?: string;
  describedBy?: string;
  disabled?: boolean;
  /** 44px tall below `sm` for comfortable touch targets, 40px from `sm` up. */
  mobileTall?: boolean;
  /** Explicit height classes (overrides `mobileTall`), e.g. `h-11 md:h-10`. */
  heightClassName?: string;
  /** Tighter padding and type for dense layouts such as bulk rows. */
  compact?: boolean;
  /** Marks the group invalid (red inset ring + `aria-invalid`). */
  invalid?: boolean;
  className?: string;
}

function getSelectedToneClass(tone: SegmentedControlOption<string>["tone"]): string {
  if (tone === "income") return "text-income-strong";
  if (tone === "expense") return "text-expense-strong";
  return "text-ink";
}

/**
 * Accessible segmented control (radio group semantics with roving tabindex and
 * arrow-key navigation). The selected segment is a raised white pill on a
 * slate track; income/expense selections only tint the icon and text.
 */
export function SegmentedControl<T extends string>({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  labelledBy,
  describedBy,
  disabled = false,
  mobileTall = false,
  heightClassName,
  compact = false,
  invalid = false,
  className,
}: SegmentedControlProps<T>) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  function focusAndSelect(index: number) {
    if (disabled) return;
    const count = options.length;
    if (count === 0) return;
    const clamped = ((index % count) + count) % count;
    const option = options[clamped];
    if (!option) return;
    buttonRefs.current[clamped]?.focus();
    if (option.value !== value) onChange(option.value);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        focusAndSelect(selectedIndex + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        focusAndSelect(selectedIndex - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAndSelect(0);
        break;
      case "End":
        event.preventDefault();
        focusAndSelect(options.length - 1);
        break;
      default:
        break;
    }
  }

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={labelledBy ? undefined : ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      aria-invalid={invalid || undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        "inline-grid auto-cols-fr grid-flow-col items-center gap-0.5 rounded-input bg-subtle-strong p-0.5",
        heightClassName ?? (mobileTall ? "h-11 sm:h-10" : "h-10"),
        invalid && "ring-1 ring-inset ring-expense/70",
        disabled && "opacity-60",
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
            className={cn(
              "focus-ring inline-flex h-full min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-[6px] font-medium transition-colors duration-150",
              compact
                ? "px-1.5 text-xs sm:px-2 sm:text-[13px]"
                : "px-1.5 text-[13px] sm:gap-1.5 sm:px-2.5 sm:text-sm",
              disabled && "cursor-not-allowed",
              selected
                ? cn("bg-surface shadow-card", getSelectedToneClass(option.tone))
                : "text-ink-secondary hover:text-ink",
            )}
          >
            {Icon ? (
              <Icon
                className={cn("size-4 shrink-0", option.iconClassName)}
                aria-hidden="true"
              />
            ) : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
