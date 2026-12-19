import { CircleAlert, CircleCheck, Info } from "lucide-react";

import { cn } from "@/lib/utils";

type FormAlertTone = "error" | "success" | "info";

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
};

interface FormAlertProps {
  tone?: FormAlertTone;
  title: string;
  description?: string;
  className?: string;
}

/** Inline form-level feedback banner (errors, confirmations, session notices). */
export function FormAlert({ tone = "error", title, description, className }: FormAlertProps) {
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
      <div className="min-w-0">
        <p className={cn("text-sm font-medium leading-snug", style.title)}>{title}</p>
        {description ? (
          <p className={cn("mt-0.5 text-[13px] leading-relaxed", style.description)}>
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}
