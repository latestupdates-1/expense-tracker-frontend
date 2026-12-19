"use client";

import { Check } from "lucide-react";

import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
  getPasswordStrength,
  isPasswordLengthValid,
} from "@/lib/auth/validation";
import { cn } from "@/lib/utils";

interface PasswordRequirementsProps {
  id?: string;
  password: string;
  className?: string;
}

/**
 * Live checklist of the backend's password rules plus a subtle strength
 * indicator. Each rule pairs an icon with its text (and a screen-reader
 * "Met"/"Not met" prefix), so status never depends on colour alone.
 */
export function PasswordRequirements({ id, password, className }: PasswordRequirementsProps) {
  const strength = getPasswordStrength(password);
  const checks = [
    {
      id: "length",
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      met: isPasswordLengthValid(password),
    },
    ...PASSWORD_REQUIREMENTS.map((rule) => ({
      id: rule.id,
      label: rule.label,
      met: rule.pattern.test(password),
    })),
  ];

  return (
    <div id={id} className={cn("rounded-control border border-line bg-subtle p-3.5", className)}>
      {password ? (
        <div className="mb-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-ink-secondary">Password strength</span>
            <span className="text-xs font-medium text-ink" aria-live="polite">
              {strength.label}
            </span>
          </div>
          <div className="mt-1.5 flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((segment) => (
              <span
                key={segment}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors duration-150",
                  strength.score >= segment ? "bg-brand" : "bg-line",
                )}
              />
            ))}
          </div>
        </div>
      ) : null}

      <p className="text-xs font-medium text-ink">Password must include:</p>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {checks.map((check) => (
          <li
            key={check.id}
            className={cn(
              "flex items-center gap-1.5 text-[13px] leading-snug",
              check.met ? "text-ink" : "text-ink-secondary",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full border",
                check.met
                  ? "border-brand bg-brand text-on-brand"
                  : "border-line-strong bg-surface text-transparent",
              )}
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
            <span>
              <span className="sr-only">{check.met ? "Met: " : "Not met: "}</span>
              {check.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
