"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";

import { errorInputClassName, Field, inputClassName } from "@/components/ui/field";
import { cn } from "@/lib/utils";

interface PasswordInputProps extends Omit<ComponentProps<"input">, "id" | "type" | "className"> {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  /** Extra element IDs that describe the input (for example the requirements list). */
  extraDescribedBy?: string;
  /** Optional control aligned to the right of the label row (for example "Forgot password?"). */
  labelAction?: ReactNode;
}

/**
 * Password field with a show/hide toggle. The toggle is a real button with an
 * accessible name that reflects the next action ("Show password" / "Hide
 * password") and meets the 44px touch-target size.
 */
export function PasswordInput({
  id,
  label,
  error,
  hint,
  optional,
  extraDescribedBy,
  labelAction,
  ...inputProps
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Hide password" : "Show password";

  return (
    <Field
      id={id}
      label={label}
      error={error}
      hint={hint}
      optional={optional}
      labelAction={labelAction}
    >
      {(control) => {
        const describedBy =
          [control["aria-describedby"], extraDescribedBy].filter(Boolean).join(" ") || undefined;
        return (
          <div className="relative">
            <input
              {...inputProps}
              {...control}
              aria-describedby={describedBy}
              type={visible ? "text" : "password"}
              spellCheck={false}
              autoCapitalize="none"
              className={cn(inputClassName, "pr-12", error && errorInputClassName)}
            />
            <button
              type="button"
              onClick={() => setVisible((current) => !current)}
              aria-label={toggleLabel}
              aria-pressed={visible}
              title={toggleLabel}
              disabled={inputProps.disabled}
              className="focus-ring absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-input text-ink-secondary transition-colors duration-150 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              {visible ? (
                <EyeOff className="size-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="size-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        );
      }}
    </Field>
  );
}
