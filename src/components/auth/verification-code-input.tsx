"use client";

import { CircleAlert } from "lucide-react";
import type { Ref } from "react";

import { errorInputClassName } from "@/components/ui/field";
import { sanitizeOtpCode, OTP_LENGTH } from "@/lib/auth/validation";
import { cn } from "@/lib/utils";

interface VerificationCodeInputProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Muted helper shown under the input when there is no error. */
  hint?: string;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
}

/**
 * Single-input one-time-code field. Non-digits (spaces, hyphens, letters) are
 * stripped on input and paste; the HTML maxLength tolerates one separator so
 * pasted values like `123 456` and `123-456` survive long enough to sanitize.
 */
export function VerificationCodeInput({
  id,
  label = "Verification code",
  value,
  onChange,
  error,
  hint,
  disabled,
  inputRef,
  autoFocus,
}: VerificationCodeInputProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="mt-1.5">
        <input
          ref={inputRef}
          id={id}
          name="code"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={OTP_LENGTH + 1}
          autoFocus={autoFocus}
          spellCheck={false}
          autoCapitalize="none"
          placeholder="••••••"
          value={value}
          onChange={(event) => onChange(sanitizeOtpCode(event.target.value))}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          aria-required="true"
          disabled={disabled}
          className={cn(
            "focus-ring h-14 w-full rounded-input border border-line bg-surface px-2 text-center text-[clamp(1.5rem,6vw,1.75rem)] font-semibold leading-none tracking-[clamp(0.22em,2.8vw,0.4em)] text-ink tabular-nums placeholder:text-ink-muted/50 transition-colors duration-150 hover:border-line-strong focus:border-brand disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70",
            error && errorInputClassName,
          )}
        />
      </div>
      {error ? (
        <p
          id={errorId}
          className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-expense-strong"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
