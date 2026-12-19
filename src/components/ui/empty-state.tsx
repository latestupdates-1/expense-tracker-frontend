import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cardClassName } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
  /** Render inside an existing card instead of adding its own card surface. */
  embedded?: boolean;
}

/** Calm, centred empty state for sections without data yet. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  embedded = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        !embedded && cardClassName,
        "flex flex-col items-center justify-center px-6 text-center",
        embedded ? "py-12 sm:py-14" : "py-14",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-subtle-strong text-ink-secondary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-secondary">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
