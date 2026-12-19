import { ChevronDown, CircleAlert } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Shared text input styling used by auth, onboarding and settings forms. */
export const inputClassName =
  "focus-ring h-11 w-full rounded-input border border-line bg-surface px-3.5 text-base text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-line-strong focus:border-brand disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70 sm:text-[15px]";

/** Error border treatment layered on top of `inputClassName`. */
export const errorInputClassName =
  "border-expense-strong/70 hover:border-expense-strong focus:border-expense-strong";

/** Shared native select styling (paired with `NativeSelect`). */
export const selectClassName = cn(
  inputClassName,
  "appearance-none pr-9",
);

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

interface FieldProps {
  id: string;
  label: string;
  /** Supporting text shown below the control when there is no error. */
  hint?: ReactNode;
  /** Validation message; replaces the hint and is announced as an alert. */
  error?: string;
  optional?: boolean;
  /** Optional control aligned to the right of the label row (for example "Forgot password?"). */
  labelAction?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Accessible form field: associates the label with the control, wires
 * `aria-describedby`/`aria-invalid`/`aria-required`, and renders either the
 * helper text or the error message directly beneath the control.
 */
export function Field({
  id,
  label,
  hint,
  error,
  optional = false,
  labelAction,
  className,
  children,
}: FieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
          {optional ? (
            <span className="ml-1.5 text-[13px] font-normal text-ink-secondary">Optional</span>
          ) : null}
        </label>
        {labelAction}
      </div>
      <div className="mt-1.5">
        {children({
          id,
          "aria-describedby": describedBy,
          "aria-invalid": error ? true : undefined,
          "aria-required": optional ? undefined : true,
        })}
      </div>
      {error ? (
        <p
          id={errorId}
          className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-expense-strong"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface NativeSelectProps extends ComponentProps<"select"> {
  hasError?: boolean;
  wrapperClassName?: string;
}

/** Native `<select>` with consistent styling and a decorative chevron. */
export function NativeSelect({
  hasError = false,
  className,
  wrapperClassName,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <select
        {...props}
        className={cn(selectClassName, hasError && errorInputClassName, className)}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
      />
    </div>
  );
}
