"use client";

import {
  formatClock,
  useRemainingSeconds,
  type Countdown,
} from "./use-countdown";

interface ResendButtonProps {
  cooldown: Countdown | null;
  resending: boolean;
  onResend: () => void;
  disabled?: boolean;
}

/**
 * Text button with a timestamp-based cooldown ("Resend code in 0:42"). The
 * ticking label is not a live region; a separate polite status region only
 * changes once, when the cooldown finishes and resending is available again.
 */
export function ResendButton({ cooldown, resending, onResend, disabled }: ResendButtonProps) {
  const remaining = useRemainingSeconds(cooldown);
  const coolingDown = remaining > 0;
  const availableAnnouncement =
    cooldown !== null && remaining === 0 ? "Resend code is available." : "";

  return (
    <>
      <button
        type="button"
        onClick={onResend}
        disabled={coolingDown || resending || disabled}
        className="focus-ring inline-flex min-h-11 items-center rounded-sm px-1.5 text-sm font-medium text-brand-strong underline-offset-4 enabled:hover:underline disabled:cursor-default disabled:text-ink-secondary"
      >
        {resending ? (
          "Sending…"
        ) : coolingDown ? (
          <>
            Resend code in <span className="ml-1 tabular-nums">{formatClock(remaining)}</span>
          </>
        ) : (
          "Resend code"
        )}
      </button>
      <span role="status" className="sr-only">
        {availableAnnouncement}
      </span>
    </>
  );
}
