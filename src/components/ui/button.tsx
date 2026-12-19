import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "lg" | "md" | "sm";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-brand-strong text-on-brand hover:bg-brand-strong-hover active:bg-brand-strong-hover",
  secondary: "border border-line bg-surface text-ink hover:bg-subtle",
  ghost: "text-ink-secondary hover:bg-subtle-strong hover:text-ink",
};

// 44px minimum touch target on mobile, compact height from `sm` up.
const SIZE_CLASSES: Record<ButtonSize, string> = {
  lg: "h-11 px-4 text-sm",
  md: "h-11 px-4 text-sm sm:h-10",
  sm: "h-11 px-3 text-sm sm:h-9",
};

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** Primary action button with consistent hover, focus and disabled states. */
export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "focus-ring inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors duration-150",
        "disabled:pointer-events-none disabled:opacity-50",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}
