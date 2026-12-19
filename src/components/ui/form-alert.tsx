import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type FormAlertTone = "error" | "success" | "info" | "warning";

const TONE_STYLES: Record<
  FormAlertTone,
  { container: string; icon: string; title: string; description: string; Icon: typeof Info }
> = {
  error: {
    container: "border-expense-strong/25 bg-expense-soft",
    icon: "text-expense-strong",
    title: "text-expense-strong",
    description: "text-expense-strong",
    Icon: CircleAlert,
  },
  success: {
    container: "border-brand/25 bg-brand-soft",
    icon: "text-brand-strong",
    title: "text-brand-strong",
    description: "text-ink-secondary",
    Icon: CircleCheck,
  },
  info: {
    container: "border-info/20 bg-info-soft",
    icon: "text-info",
    title: "text-ink",
    description: "text-ink-secondary",
    Icon: Info,
  },
  warning: {
    container: "border-warning-line bg-warning-soft",
    icon: "text-warning-strong",
    title: "text-warning-strong",
    description: "text-warning-strong",
    Icon: CircleAlert,
  },
};

interface FormAlertProps {
  tone?: FormAlertTone;
  title: ReactNode;
  description?: ReactNode;
  className?: string;
  /** When provided, renders a dismiss button on the right of the alert. */
  onDismiss?: () => void;
  dismissLabel?: string;
}

/** Inline form-level feedback banner (errors, confirmations, session notices). */
export function FormAlert({
  tone = "error",
  title,
  description,
  className,
  onDismiss,
  dismissLabel = "Dismiss",
}: FormAlertProps) {
  const style = TONE_STYLES[tone];
  const Icon = style.Icon;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-control border px-3.5 py-3",
        style.container,
        className,
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", style.icon)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium leading-snug", style.title)}>{title}</p>
        {description ? (
          <p className={cn("mt-0.5 text-[13px] leading-relaxed", style.description)}>
            {description}
          </p>
        ) : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className={cn(
            "focus-ring -my-1.5 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-control transition-colors duration-150 hover:bg-surface/60",
            style.icon,
          )}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
