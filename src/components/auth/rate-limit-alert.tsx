"use client";

import { CircleAlert } from "lucide-react";

import { formatWaitSpoken, formatWaitVisible, type Countdown } from "./use-countdown";

interface RateLimitAlertProps {
  countdown: Countdown;
  /** Remaining seconds; passed by the caller so both use the same ticker. */
  remaining: number;
}

/**
 * Inline rate-limit message. The visible countdown ticks (m:ss under two
 * minutes, otherwise "about n minutes"); assistive tech hears the initial wait
 * once instead of every tick.
 */
export function RateLimitAlert({ countdown, remaining }: RateLimitAlertProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-control border border-expense-strong/25 bg-expense-soft px-3.5 py-3"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-expense-strong" aria-hidden="true" />
      <p className="text-sm font-medium leading-snug text-expense-strong">
        <span aria-hidden="true">
          Too many attempts. Please try again in {formatWaitVisible(remaining)}.
        </span>
        <span className="sr-only">
          Too many attempts. Please try again in {formatWaitSpoken(countdown.initialSeconds)}.
        </span>
      </p>
    </div>
  );
}
