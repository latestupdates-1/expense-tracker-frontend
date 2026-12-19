import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SectionErrorProps {
  title: string;
  message?: string;
  onRetry: () => void;
  /** Stack the retry button under the message (compact cards). */
  stacked?: boolean;
  className?: string;
}

/**
 * Inline error state shown inside a dashboard card. `role="alert"` announces
 * the failure, and Retry re-fetches only the section that owns this card.
 */
export function SectionError({
  title,
  message,
  onRetry,
  stacked = false,
  className,
}: SectionErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex gap-3",
        stacked ? "flex-col items-start" : "flex-col items-start sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-expense-soft text-expense-strong"
        >
          <TriangleAlert className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{title}</p>
          {message ? (
            <p className="mt-0.5 text-[13px] leading-snug text-ink-secondary">{message}</p>
          ) : null}
        </div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={onRetry}
        className={cn("shrink-0", !stacked && "self-start sm:self-auto")}
      >
        <RotateCcw className="size-4" aria-hidden="true" />
        Retry
      </Button>
    </div>
  );
}
